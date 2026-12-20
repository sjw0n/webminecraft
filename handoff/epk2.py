import zlib
def parse(raw):
    o=0;heads=[];ents=[]
    while True:
        t=raw[o:o+4];o+=4
        if t==b'HEAD':
            l=raw[o];o+=1;nm=raw[o:o+l];o+=l
            n=int.from_bytes(raw[o:o+4],'big');o+=4
            heads.append((nm,raw[o:o+n]));o+=n
            assert raw[o:o+1]==b'>';o+=1
        elif t==b'FILE':
            l=raw[o];o+=1;name=raw[o:o+l].decode();o+=l
            n=int.from_bytes(raw[o:o+4],'big');o+=4
            body=raw[o:o+n];o+=n
            data=body[4:-1]
            ents.append((name,data,body[:4]))
            assert raw[o:o+1]==b'>',(name,raw[o:o+4]);o+=1
        else:
            return heads,ents,raw[o-4:]
