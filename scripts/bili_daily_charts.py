"""Daily chart semantics separated from image rendering."""
COLORS=("#2454CF","#E88DB3","#6A54B5","#3B9788","#E8B547","#A6B1D5")

def run_segments(bins):
    out=[]; segment=[]
    for pos,item in enumerate(bins):
        if item["count"] is None:
            if segment:out.append(segment)
            segment=[]
        else:
            segment.append((pos,item["count"],item["state"]))
    if segment:out.append(segment)
    return out

def category_slices(count,tags,covered):
    top=list(tags[:5])
    out=[{"label":label,"count":n,"color":COLORS[i]} for i,(label,n) in enumerate(top)]
    other=covered-sum(n for _,n in top)
    if other>0:out.append({"label":"其他平台分区","count":other,"color":COLORS[-1]})
    missing=count-covered
    if missing>0:out.append({"label":"未知分区","count":missing,"color":"#D6DEEE"})
    return out
