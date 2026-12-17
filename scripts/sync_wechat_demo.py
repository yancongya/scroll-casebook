#!/usr/bin/env python3
"""Build the public, synthetic WeChat gallery, never opening a chat or device.

Run: python3 scripts/sync_wechat_demo.py [--verify]
Requires Pillow and Noto Sans CJK SC for rendering only; set WECHAT_DEMO_FONTS
to a directory containing NotoSansCJK-{Regular,Bold}.ttc on non-Linux hosts.
"""
import argparse
import base64
from datetime import datetime, timedelta, timezone
from functools import lru_cache
from hashlib import sha256
from io import BytesIO
import json
import os
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from modules.local_pipeline import plan, validate_result, verify_artifact
from scripts.draw_repo_footer import QR_MATRIX, REPO_URL

BASE = ROOT / 'landing/public/skill-media/wechat'
MODULE = ROOT / 'landing/src/data/generatedWechatDemo.ts'
PERIODS = {'daily': ('日报', 1), 'weekly': ('周报', 7), 'monthly': ('月报', 30)}
MODES = {'standard': ('标准', 60), 'deep': ('深度', 25), 'full': ('全文', 0)}
START = datetime(2025, 6, 1, 4, tzinfo=timezone(timedelta(hours=8)))
PAPER, INK, GREEN, MUTED, ORANGE = '#F8F5ED', '#193732', '#126759', '#57746D', '#C75931'
TEALS = ['#ECF0E9', '#D6EAE1', '#B6DBCE', '#8BC8B4', '#5EAD99', '#308A77', '#105F54']


def sample(period, mode):
    label, days = PERIODS[period]
    analysis, threshold = MODES[mode]
    # Match the 04:00-based, 24-column matrix in WechatPluginShowcase.
    matrix = [[(i * 3 + h * 7 + (i + h) % 5) % 7 if 3 < h < 20 else int((i + h) % 5 == 0)
               for h in range(24)] for i in range(days)]
    daily = list(map(sum, matrix))
    count = sum(daily)
    names = ['折纸船', '小画框', '豆沙包', '斑马线', '雾蓝', '半张纸', '云朵灯', '青团', '木棉', '薄荷']
    weights = [19, 16, 14, 11, 10, 9, 7, 6, 5, 3]
    shares = [count * weight // 100 for weight in weights]
    for i in range(count - sum(shares)):
        shares[i] += 1
    topics = [
        ('工具求助', '导出后少了一帧。大家把工程缩到三秒，找到了时间区间的边界。'),
        ('复盘整理', '小画框把复现步骤写进检查单：核对帧率、起止帧，再看最后一帧。'),
        ('补充验证', '两种帧率各试一次，先对照序列帧数量，再合成预览片。'),
        ('群聊拾遗', '有人提议把排错记录做成翻页动画。下次分享会先看分镜。'),
    ][:dict(standard=2, deep=3, full=4)[mode]]
    return dict(
        schema='scroll-casebook/wechat-public-demo-v1', synthetic=True,
        title=f'纸飞机工作室 · 群聊{label}', period=period, analysis=mode, threshold=threshold,
        note='公开合成样稿，人物与内容均为虚构。没有连接设备，没有读取聊天。',
        start=START.isoformat(), end_exclusive=(START + timedelta(days=days)).isoformat(),
        subtitle='2025.06.01' + (f' — 06.{days:02}' if days > 1 else '') + f'  /  04:00 换日  /  {analysis}分析 · 阈值 {threshold}',
        summary=dict(messages=count, speakers=len(names), days=days),
        hourly=matrix, daily=daily, columns=[f'{(h+4)%24:02}:00' for h in range(24)],
        headline='从少一帧的求助，到一张导出检查单',
        topics=[dict(title=t, note=n) for t, n in topics],
        ranking=[dict(name=n, messages=m) for n, m in zip(names, shares)],
    )


@lru_cache(None)
def font(size, bold):
    from PIL import ImageFont
    directory = Path(os.getenv('WECHAT_DEMO_FONTS', '/usr/share/fonts/opentype/noto'))
    return ImageFont.truetype(str(directory / f"NotoSansCJK-{'Bold' if bold else 'Regular'}.ttc"), size, index=2)


def render(r, path):
    from PIL import Image, ImageDraw
    totals, rows = r['daily'], r['hourly']
    days = len(rows)
    image = Image.new('RGB', (1080, 2700), PAPER)
    draw = ImageDraw.Draw(image)

    def text(x, y, val, size=23, color=INK, bold=False, align='l'):
        face = font(size, bold)
        assert draw.textlength(str(val), font=face) <= (1040-x if align == 'l' else 1040), val
        draw.text((x, y), str(val), font=face, fill=color, anchor=align + 'm')

    def panel(y, height):
        draw.rounded_rectangle((40, y, 1040, y+height), 24, fill='#FFFDF8', outline='#DCE2D8', width=2)

    text(48, 56, '04    /    WECHAT    +    GROUP RECAP', 22, GREEN, True)
    text(1032, 56, '合成样稿  /  SYNTHETIC', 22, ORANGE, True, 'r')
    draw.line((48, 90, 1032, 90), GREEN, 3)
    text(46, 151, r['title'], 51, INK, True)
    text(50, 215, r['subtitle'], 25, MUTED)
    for x, (key, value) in zip([50, 390, 730], [('演示消息', sum(totals)), ('活跃群友', 10), ('覆盖天数', days)]):
        text(x, 300, f'{value:,}', 56, GREEN, True)
        text(x + 160, 308, key, 24, MUTED)
    chart_start = 374
    chart_height = 330 if days == 1 else 478 + days * 24
    panel(chart_start, chart_height)
    text(76, 430, '群聊活跃度', 32, INK, True)
    text(1004, 430, '每小时消息数' if days == 1 else f'单日峰值  06.{totals.index(max(totals))+1:02}   /   {max(totals)} 条', 23, GREEN, True, 'r')
    for y in [485, 546, 607]:
        draw.line((138, y, 948, y), '#DFEBE3', 2)
    for h in (0, 4, 8, 12, 16, 20, 23):
        text(157 + h * 34, 645 if days == 1 else 709, r['columns'][h], 19, MUTED, False, 'm')
    if days == 1:
        for h, n in enumerate(rows[0]):
            x = 141 + h * 34
            if n:
                draw.rounded_rectangle((x, 607 - n*28, x+27, 607), 6, fill=TEALS[n+1])
                text(x+14, 588 - n*28, n, 18, GREEN, True, 'm')
    else:
        points = [(140+i*812/(days-1), 607-n*122/max(totals)) for i,n in enumerate(totals)]
        draw.polygon([(140,607), *points, (952,607)], fill='#E8F3EC')
        draw.line(points, GREEN, 4, joint='curve')
        for (x,y), n in zip(points, totals):
            draw.ellipse((x-6, y-6, x+6, y+6), ORANGE if n == max(totals) else GREEN)
        for i in (range(days) if days == 7 else [0, 5, 10, 15, 20, 25, 29]):
            text(points[i][0], 639, f'06.{i+1:02}', 19, GREEN, False, 'm')
        draw.line((76, 673, 1004, 673), '#E1E8DE', 2)
        text(119, 709, '日期', 18, MUTED, False, 'r')
        text(1000, 709, '合计', 18, MUTED, False, 'r')
        for i, row in enumerate(rows):
            y = 739 + i*24
            text(119, y+10, f'{i+1:02}', 18, MUTED, False, 'r')
            text(1000, y+10, totals[i], 18, GREEN, True, 'r')
            for h, n in enumerate(row):
                x = 141 + h*34
                draw.rounded_rectangle((x, y, x+31, y+20), 4, TEALS[n])
        y = 764 + days*24
        text(74, y+10, '日量', 21, GREEN, True)
        ribbon = Image.new('RGB', (days,1))
        for i,n in enumerate(totals):
            ribbon.putpixel((i,0), tuple(bytes.fromhex(TEALS[1 + round(5*n/max(totals))][1:])))
        image.paste(ribbon.resize((812,20), Image.Resampling.BICUBIC), (140,y))
        text(140, y+49, '06.01', 19, MUTED)
        text(546, y+49, '深色表示更多消息  ·  每行一天，每列一小时', 19, MUTED, False, 'm')
        text(952, y+49, f'06.{days:02}', 19, MUTED, False, 'r')
    chart_end = chart_start + chart_height
    y = chart_end + 24
    panel(y, 138 + len(r['topics'])*70)
    text(76, y+54, '话题手记', 30, GREEN, True)
    text(76, y+110, r['headline'], 34, INK, True)
    for i, topic in enumerate(r['topics']):
        t = y+174+i*70
        text(76, t, topic['title'], 23, ORANGE, True)
        text(206, t, topic['note'], 23)
    y += 162 + len(r['topics'])*70
    panel(y, 428)
    text(76, y+51, '活跃群友', 31, INK, True)
    text(1003, y+51, 'TOP 10    /    消息数', 21, MUTED, True, 'r')
    for i, entry in enumerate(r['ranking']):
        if i < 3:
            x = 74 + i*315
            draw.rounded_rectangle((x, y+98, x+296, y+211), 14, ['#FBEACC','#E1F0EB','#F3E6DE'][i])
            text(x+21, y+130, ['01   冠军','02   亚军','03   季军'][i], 20, MUTED, True)
            text(x+21, y+174, entry['name'], 28, INK, True)
            text(x+270, y+174, entry['messages'], 28, GREEN, True, 'r')
        else:
            x, t = 80+((i-3)//4)*498, y+252+((i-3)%4)*45
            text(x,t,f'{i+1:02}',21,MUTED,True)
            text(x+67,t,entry['name'])
            text(x+421,t,entry['messages'],22,GREEN,True,'r')
    y += 522
    text(52, y-23, r['note'], 22, MUTED)
    text(52, y+23, '扫码查看开源项目与安装说明   /   github.com/yancongya/scroll-casebook', 21, GREEN, True)
    for i,row in enumerate(QR_MATRIX):
        for j,bit in enumerate(row):
            if bit == '1':
                x,t = 934+3*j, y-43+3*i
                draw.rectangle((x,t,x+2,t+2),INK)
    assert y+90 <= image.height
    image.crop((0,0,1080,y+90)).save(path, optimize=True)
    chart = BytesIO()
    image.crop((40,chart_start,1041,chart_end+1)).save(chart, format='PNG', optimize=True)
    return base64.b64encode(chart.getvalue()).decode()


def documents(r):
    stats = r['summary']
    summary = f"{stats['messages']:,} 条演示消息　/　{stats['speakers']} 位群友　/　{stats['days']} 天"
    topics = ''.join(f"<p><b>{t['title']}</b>　{t['note']}</p>" for t in r['topics'])
    ranks = ''.join(f"<li>{t['name']}<strong>{t['messages']}</strong></li>" for t in r['ranking'])
    days = ''.join(f"<li>06.{i+1:02}<strong>{n}</strong></li>" for i, n in enumerate(r['daily']))
    html = f"""<!doctype html>
<html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>合成样稿 · {r['title']}</title>
<style>
*{{box-sizing:border-box}}body{{margin:auto;max-width:840px;padding:4%;font:16px/1.75 system-ui,sans-serif;color:{INK};background:{PAPER}}}
section,details{{background:#fffdf8;padding:1.1rem 1.4rem;margin:1rem 0;border:1px solid #dce2d8;border-radius:16px}}
small,b{{color:{ORANGE};font-weight:700}}a,strong,h2,summary{{color:{GREEN}}}
h1,h2{{margin:0;font-size:clamp(22px,4vw,29px)}}p{{margin:.6rem 0}}
img{{width:100%;display:block}}summary{{cursor:pointer}}ol{{columns:2;column-gap:4rem;padding-left:1.8rem}}
li{{break-inside:avoid}}li::marker{{color:{MUTED}}}strong{{float:right}}
@media(max-width:420px){{ol{{columns:1}}}}
</style><body><small>04　/　WECHAT　·　合成样稿　/　SYNTHETIC</small>
<h1>{r['title']}</h1><p>{r['subtitle']}</p><p>{summary}</p>
<img alt="群聊活跃度：每天从 04:00 起，颜色越深消息越多" src="data:image/png;base64,__CHART__">
<details><summary>查看每天的消息数</summary><ol>{days}</ol></details>
<section><h2>{r['headline']}</h2>{topics}</section>
<section><h2>活跃群友 · TOP 10</h2><ol>{ranks}</ol></section>
<footer>{r['note']} <a href="{REPO_URL}">项目说明</a></footer></body></html>"""
    lines = [f"# {r['title']}", "", f"> {r['note']}", "", r['subtitle'], "", summary, "",
             f"## {r['headline']}", ""]
    lines.extend(f"- {t['title']}：{t['note']}" for t in r['topics'])
    lines.extend(["", "## 活跃群友 · TOP 10", ""])
    lines.extend(f"{i+1}. {t['name']} · {t['messages']} 条" for i,t in enumerate(r['ranking']))
    lines.extend(["", "## 每日消息量 · 北京时间 04:00 换日", ""])
    lines.extend(f"- 06.{i+1:02} · {n} 条" for i,n in enumerate(r['daily']))
    return html, '\n'.join(lines + ["", f"[项目说明]({REPO_URL})", ""])


def build(verify=False):
    revision = json.loads((ROOT / 'presets/local-environment-v1.json').read_text('utf-8'))['mac']['revision']
    bundles = {}
    for period in PERIODS:
        entry = bundles[period] = {}
        for mode in MODES:
            directory = BASE / period / mode
            r = sample(period, mode)
            html, md = documents(r)
            png = directory / 'report.png'
            if verify:
                text = (directory / 'report.html').read_text('utf-8')
                chart = text.split('data:image/png;base64,', 1)[1].split('"', 1)[0]
                if not base64.b64decode(chart, validate=True).startswith(b'\x89PNG\r\n\x1a\n'):
                    raise ValueError('Invalid inline chart')
            else:
                directory.mkdir(exist_ok=True, parents=True)
                chart = render(r, png)
            if chart != entry.setdefault('chart', chart):
                raise ValueError('Report totals should not vary with analysis mode')
            start, end = (datetime.fromisoformat(r[k]).astimezone(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
                          for k in ('start', 'end_exclusive'))
            job = plan('wechat-summary', 'public-demo-' + mode, period, start, end, revision)
            receipt = dict(schema='casebook-local-result/v1', job_id=job['job_id'], status='ready',
                           artifact=dict(name=png.name, sha256=sha256(png.read_bytes()).hexdigest(), bytes=png.stat().st_size))
            verify_artifact(validate_result(job, receipt), png)
            # The envelope clearly distinguishes this simulated receipt from a live job.
            evidence = dict(synthetic=True, job=job, result=receipt)
            entry[mode] = dict(html=html, md=md, report=r, evidence=evidence)
            for name, content in [('report.html', html.replace('__CHART__', chart)), ('report.md', md),
                                  ('report.json', json.dumps(r, ensure_ascii=False, indent=2)),
                                  ('receipt.json', json.dumps(evidence, ensure_ascii=False, indent=2))]:
                output(directory / name, content, verify)
    output(MODULE, '// Generated by scripts/sync_wechat_demo.py. Public fixtures only.\n'
           + 'export const WECHAT_DEMOS = ' + json.dumps(bundles, ensure_ascii=False, separators=(',', ':')) + ';\n', verify)
    print('Verified 9 synthetic WeChat bundles' if verify else 'Rendered 9 synthetic WeChat bundles')


def output(path, content, verify):
    if verify:
        if path.read_bytes() != content.encode():
            raise ValueError(f'Outdated WeChat demo: {path}')
    else:
        path.write_bytes(content.encode())


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--verify', action='store_true', help='Check files and receipts without rendering')
    build(parser.parse_args().verify)
