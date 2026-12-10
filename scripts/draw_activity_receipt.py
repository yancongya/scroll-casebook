"""Optional operation receipt. Empty and unverified categories produce no placeholders."""
from bili_activity_diff import summary,window_label

def draw_receipt(y,d,T,rr,line,fit,rows,Ink):
    if not rows:return y
    h=160+110*len(rows)
    rr(63,y+7,984,h,"#CBD6F1",17)
    rr(56,y,984,h,"#FFF8ED",17)
    rr(93,y+27,52,35,"#A23C64",8)
    T(119,y+34,"＋",20,"#FFFFFF",True,"mt")
    T(161,y+23,"这次动了什么？",34,"#293557",True)
    T(94,y+79,"只列有证据的变化，不把库存数算作互动次数。",18,"#566789")
    for i,row in enumerate(rows):
        a=y+115+i*110
        rr(94,a,908,94,["#F4E0EE","#DFEAFF","#DCECE6"][i%3],11)
        T(110,a+10,row["label"],21,"#293557",True)
        T(275,a+8,summary(row),26,"#86385E",True)
        range0=window_label(row)+(" · 仍在收藏夹内" if row["method"]=="timestamp" else "")
        T(111,a+46,range0,17,"#566789")
        if row["examples"]:
            T(110,a+70,"例如：",15,"#566789")
            Ink(157,a+70,fit("、".join(row["examples"]),15,824),15,whole=True)
    T(94,y+h-33,"清单差异不等于完整操作日志；期间先加再移除的条目不一定能看到。",17,"#566789")
    return y+h+41
