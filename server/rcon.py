"""간단한 RCON 도구: python rcon.py "명령어" ...  (비밀번호는 rcon.txt, 이 PC 안에서만 접속)"""
import socket
import struct
import sys

S = r'E:\webcraft\mcserver'


def run(cmds):
    pw = open(S + r'\rcon.txt').read().strip()
    s = socket.create_connection(('127.0.0.1', 25575), timeout=10)

    def send(i, t, body):
        b = struct.pack('<ii', i, t) + body.encode() + b'\x00\x00'
        s.sendall(struct.pack('<i', len(b)) + b)

    def recv():
        n = struct.unpack('<i', s.recv(4))[0]
        d = b''
        while len(d) < n:
            d += s.recv(n - len(d))
        return struct.unpack('<ii', d[:8]), d[8:-2].decode('utf-8', 'replace')

    send(1, 3, pw)
    (rid, _), _ = recv()
    if rid == -1:
        raise SystemExit('rcon login failed')
    for c in cmds:
        send(2, 2, c)
        print('>', c, '\n', recv()[1])
    s.close()


if __name__ == '__main__':
    run(sys.argv[1:])
