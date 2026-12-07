"""Small original TV-character poses echoing the ticket cover, drawn for this layout."""
def stamp(d,x,y,pose):
    outline="#233A72"; white="#FFFDF4"; blue="#66A6FF"; pink="#FFA2BE"; gold="#FFD663"
    def pts(seq):return [(x+i,y+j) for i,j in seq]
    def box(a,b,c,e):return (x+a,y+b,x+c,y+e)
    def path(seq,c,w):d.line(pts(seq),fill=c,width=w,joint="curve")
    def star(a,b,r,col):
        d.polygon(pts([(a,b-r),(a+3,b-3),(a+r,b),(a+3,b+3),(a,b+r),(a-3,b+3),(a-r,b),(a-3,b-3)]),fill=col)
    d.ellipse(box(-6,4,94,92),fill="#FCF3D9",outline="#EDDFC3",width=2)
    d.ellipse(box(13,77,77,90),fill="#E3D8C0")
    path([(16,55),(6,61),(7,70)],outline,7);path([(16,55),(6,61),(7,67)],white,3)
    path([(62,57),(76,63),(80,54)],outline,7);path([(62,57),(76,63),(80,53)],white,3)
    d.rounded_rectangle(box(27,58,62,83),8,fill=pink,outline=outline,width=3)
    for k in (29,54):d.rounded_rectangle(box(k,73,k+10,86),4,fill=white,outline=outline,width=3)
    for seq in ([(32,25),(26,14),(20,8)],[(46,25),(53,12),(59,8)]):
        path(seq,outline,6);path(seq,white,2)
    d.rounded_rectangle(box(11,22,70,67),14,fill=blue,outline=outline,width=4)
    d.rounded_rectangle(box(17,26,62,59),11,fill=white,outline=outline,width=3)
    if pose in ("heat","time"):
        path([(25,40),(30,36),(36,40)],outline,3);path([(44,40),(49,36),(55,40)],outline,3)
    else:
        for i in (30,49):d.ellipse(box(i-2,36,i+2,44),fill=outline)
    for i in (25,53):d.ellipse(box(i-3,45,i+3,48),fill=pink)
    d.arc(box(35,43,44,51),0,180,fill=outline,width=2)
    if pose=="time":
        d.ellipse(box(61,5,92,36),fill=gold,outline=outline,width=3);path([(77,11),(77,22),(84,25)],outline,3)
    elif pose=="lists":
        d.rounded_rectangle(box(63,15,91,49),5,fill=gold,outline=outline,width=3)
        path([(68,34),(74,39),(85,25)],outline,3)
    elif pose=="tags":
        d.polygon(pts([(68,9),(90,15),(85,35),(70,40),(62,29)]),fill=pink,outline=outline,width=2)
        d.ellipse(box(70,14,76,19),fill=white,outline=outline,width=1);star(79,28,6,white)
    elif pose=="heat":
        d.rounded_rectangle(box(64,5,93,33),4,fill=white,outline=outline,width=2)
        for i in range(9):
            a=69+7*(i%3);b=10+7*(i//3)
            d.rectangle(box(a,b,a+5,b+5),fill=[blue,pink,gold][(i*2+i//3)%3])
    else:star(77,19,12,gold)
    star(9,18,7,pink);star(89,58,6,blue)
