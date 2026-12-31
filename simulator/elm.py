"""Read-only ELM subset for UniversalAutoCheck. No physical CAN backend."""
import os
import argparse
import sys
import uuid
import can

SCENARIOS = ('normal','fault','missing','broken-vin','egr-reference','egr-restricted')


def frame(identifier, payload):
    msg = can.Message(arbitration_id=identifier, is_extended_id=False,
                      data=payload.ljust(8, b'\0'), check=True)
    if os.getenv('UAC_TRACE') == '1':
        print(f'{identifier:03X} {msg.data.hex(" ").upper()}', file=sys.stderr, flush=True)
    return msg


class Lab:
    def __init__(self, scenario):
        self.default = self.scenario = scenario
        channel = str(uuid.uuid4())
        self.adapter, self.vehicle = [
            can.Bus(interface='virtual', channel=channel, ignore_config=True)
            for _ in range(2)
        ]
        self.reset()

    def reset(self):
        self.target = 0x7DF
        self.tick = 0
        self.sweep = -1
        self.strikes = 0
        self.pending = False

    def close(self):
        self.adapter.shutdown()
        self.vehicle.shutdown()

    def handle(self, cmd):
        cmd = cmd.upper().replace(' ', '').strip()
        if cmd == 'ATZ':
            self.reset()
            return 'ELM327 v1.5 UAC-SIM ' + self.scenario
        if cmd in ('ATE0','ATL0','ATS1','ATH1','ATCAF1','ATSP6','ATSH700','ATSH7E0','ATSH7DF'):
            if cmd.startswith('ATSH'):
                self.target = int(cmd[-3:], 16)
            return 'OK'
        if len(cmd) not in (2,4,6) or any(c not in '0123456789ABCDEF' for c in cmd):
            return '?'
        request = bytes.fromhex(cmd)
        self.adapter.send(frame(self.target, bytes([len(request)]) + request))
        packet = self.vehicle.recv(1)
        if packet is None:
            return 'NO DATA'
        key = packet.data[1:1+packet.data[0]].hex().upper()
        result = []
        for address, payload in self.respond(packet.arbitration_id, key):
            result.extend(self.transfer(address, payload))
        return '\r'.join(result) or 'NO DATA'

    def respond(self, target, key):
        vin = b'TESTCAR0000000001'
        fault = self.scenario == 'fault'
        if target == 0x700:
            if key == '220103':
                unit = 2 if fault else 1
                distance = 76122 if fault else 122508
                yield 0x708, bytes.fromhex('62 01 03') + bytes([unit]) + distance.to_bytes(3,'big')
            elif key == '221002' and self.scenario != 'missing':
                voltage = 11.8 if fault else 13.9
                yield 0x708, bytes.fromhex('62 10 02') + round(voltage*10000/12.207).to_bytes(2,'big')
            return
        if target == 0x7E0:
            ids = {'F190':vin, 'F187':b'LAB-001', 'F189':b'1.0',
                   'F191':b'BOARD-A', 'F18C':b'SIM-001'}
            if key.startswith('22') and key[2:] in ids:
                yield 0x7E8, bytes.fromhex('62'+key[2:]) + ids[key[2:]]
            elif key == '1902FF':
                yield 0x7E8, bytes.fromhex('59 02 FF' + (' 01 23 00 08' if fault else ''))
            return
        # One deterministic operating point per status poll in the scanner sweep.
        egr = self.scenario.startswith('egr-')
        if egr and key == '0101':
            self.sweep += 1
            _, error, _ = self.airpath()
            self.strikes = self.strikes + 1 if error <= -0.35 else 0
            self.pending |= self.strikes >= 3
        if key == '010C':
            self.tick += 1
        rpm = 1726 + 50 * (self.tick-1)
        values = {
            '0100':'41 00 88 18 00 00', '0101':'41 01 '+('81' if fault else '00')+' 07 00 00',
            '0105':'41 05 82', '010C':f'41 0C {rpm*4%65536:04X}', '010D':'41 0D 00',
            '03':'43 01 01 23' if fault else '43 00','07':'47 00','0A':'4A 00',
            '0900':'49 00 40 00 00 00','0902':'49 02 01 '+vin.hex(),
            '020000':'42 00 00 '+('08 00 00 00' if fault else '00 00 00 00'),
            '0600':'46 00 00 00 00 00'
        }
        if egr:
            command, error, fresh = self.airpath()
            values.update({
                '0100':'41 00 88 19 00 01', '0120':'41 20 00 18 00 00',
                '010C':'41 0C 1F 40', '010D':'41 0D 32',
                '0110':f'41 10 {round(fresh*100):04X}',
                '012C':f'41 2C {round(command*255):02X}',
                '012D':f'41 2D {round(128+128*error):02X}',
                '07':'47 01 04 01' if self.pending else '47 00'
            })
        if fault:
            values['020500']='42 05 00 7D'
        if key in values:
            yield 0x7E8, bytes.fromhex(values[key])
        if key == '0100':
            yield 0x7E9, bytes.fromhex('41 00 00 10 00 00')
        if key == '010C' and self.scenario != 'missing':
            yield 0x7E9, bytes.fromhex(values[key])

    def airpath(self):
        # Synthetic steady-speed air balance in g/s, no OEM calibration.
        step = max(0, self.sweep)
        demand = 0.2 + min(step, 2)*0.05
        restriction = min(0.8, step*0.2) if self.scenario == 'egr-restricted' else 0
        delivered = demand*(1-restriction)
        return demand, (delivered-demand)/demand, 25*(1-delivered)

    def transfer(self, address, data):
        def emit(body):
            self.vehicle.send(frame(address, body))
            rx = self.adapter.recv(1)
            if rx is None:
                raise TimeoutError('Virtual CAN timeout')
            return f'{rx.arbitration_id:03X} '+rx.data.hex(' ').upper()
        if len(data) <= 7:
            yield emit(bytes([len(data)])+data)
            return
        yield emit((0x1000+len(data)).to_bytes(2,'big')+data[:6])
        self.adapter.send(frame(address-8, bytes.fromhex('30 00 00')))
        fc = self.vehicle.recv(1)
        if fc is None or fc.data[0] != 0x30:
            return
        for seq, i in enumerate(range(6,len(data),7),1):
            if self.scenario == 'broken-vin' and seq == 2:
                seq = 3
            yield emit(bytes([0x20 | (seq%16)])+data[i:i+7])


def serve(lab, reader, writer):
    buf = bytearray()
    while True:
        b = reader.read(1)
        if not b:
            return
        if b == b'\r':
            cmd = buf.decode('ascii',errors='replace')
            if reader is sys.stdin.buffer and cmd.startswith('SIM'):
                profiles = (lab.default,) + SCENARIOS
                lab.scenario = profiles[int(cmd[3])] if len(cmd)==4 and cmd[3] in '0123456' else lab.default
                cmd = 'ATZ'
            answer = lab.handle(cmd)
            writer.write((answer+'\r>').encode('ascii'))
            writer.flush()
            buf.clear()
        elif b != b'\n' and len(buf)<64:
            buf.extend(b)


if __name__ == '__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--port', help='Emulator end of a virtual null-modem pair')
    parser.add_argument('--scenario', choices=SCENARIOS,default='normal')
    args=parser.parse_args()
    lab=Lab(args.scenario)
    try:
        if args.port:
            import serial
            with serial.Serial(args.port,38400,timeout=None) as port:
                print('UAC-SIM ready on',args.port,flush=True)
                serve(lab,port,port)
        else:
            serve(lab,sys.stdin.buffer,sys.stdout.buffer)
    finally:
        lab.close()
