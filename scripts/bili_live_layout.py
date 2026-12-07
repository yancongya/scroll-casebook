"""Shared positions for printed and live charts, measured on an 1100px ticket."""
COLORS=["#284FBA","#BC4E83","#288478","#8365BC","#C38C54","#5C709F","#9E9A99"]
HEAT=["#F6EDDB","#DCE9FF","#B4CCFA","#6A87DB","#304FA5"]
UNKNOWN="#CAC7CA"
OFFSET=22
CAL_X=377; CAL_Y=224; CAL_W=38; CAL_H=23
LENS_X=272; LENS_Y=300; LENS_R=106
def heat(v,m):
    if v is None:return UNKNOWN
    if not v:return HEAT[0]
    return HEAT[min(4,1+int(4*(v-1)/max(1,m-1)))]
def lens_data(cats,total):
    rest=total-sum(n for _,n in cats)
    return list(cats)+([("其他分区",rest)] if rest>0 else [])
