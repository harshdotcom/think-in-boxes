# A private network for one example: turns the loopback of a new network namespace on, then runs the command.
# Two examples can then both use port 8080 at the same time.   unshare -n python3 box.py command...
import fcntl, os, socket, struct, sys
s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
fcntl.ioctl(s, 0x8914, struct.pack("16sh14x", b"lo", 0x1 | 0x40))
os.execvp(sys.argv[1], sys.argv[1:])
