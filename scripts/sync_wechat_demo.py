#!/usr/bin/env python3
"""Regenerate public sample reports with the pinned original WeChat Skill.

Build:  python3 scripts/sync_wechat_demo.py --upstream /path/to/wechat-mcp-macos
Check:  python3 scripts/sync_wechat_demo.py --verify

Requires only the named Git revision and Pillow; never runs prepare, opens
WeChat, or uses a profile/database. On Linux, install fonts-noto-cjk or pass
--font and --font-index for a readable local Chinese font. The report data is
fictional; charts, layout, typography sizes, textures and footer are drawn by
the original summary_img.py at its native 2x scale.
"""
import argparse
from contextlib import contextmanager
from datetime import timedelta, timezone
from hashlib import sha256
from io import BytesIO
import json
import os
from pathlib import Path
import runpy
import struct
import subprocess
import sys
from tarfile import open as tar_open
from tempfile import TemporaryDirectory
import time
from types import ModuleType

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from modules.local_pipeline import plan, validate_result, verify_artifact

BASE = ROOT / 'landing/public/skill-media/wechat'
MODULE = ROOT / 'landing/src/data/generatedWechatDemo.ts'
PERIODS = {'daily': ('日报', 1), 'weekly': ('周报', 7), 'monthly': ('月报', 30)}
MODES = {'standard': ('标准', 60), 'deep': ('深度', 25), 'full': ('全文', 0)}
UPSTREAM = 'https://github.com/yancongya/wechat-mcp-macos'
SOURCE_FILES = ('summary_img.py', 'assets/wechat-mcp-repository-qr.png',
                'prompts/render.py', 'scripts/date_range.py', 'scripts/report_activity.py',
                'scripts/enrich_summary_json.py', 'scripts/validate_summary_json.py')
DEFAULT_LINUX_FONT = Path('/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc')
SHANGHAI = timezone(timedelta(hours=8))
ARTIFACTS = ('report.png', 'summary.md', 'summary.json', 'summary.enriched.json')
PNG_MAGIC = b'\x89PNG\r\n\x1a\n'
NAMES = ('折纸船', '小画框', '豆沙包', '斑马线', '雾蓝', '半张纸', '云朵灯', '青团', '木棉', '薄荷')
TOPICS = (
    ('工具求助', '导出后少了一帧', '大家把动画项目缩到三秒，在导出节点查到时间区间的边界。',
     '缩到三秒好找一点，先把帧率固定，再对照时间区间。'),
    ('复盘整理', '把排查整理成检查单', '导出前核对帧率、起止帧，再看渲染输出的最后一帧。',
     '节点版本和帧率写在同一个地方，下次不用翻整个群。'),
    ('补充验证', '拿两种帧率各试一次', '先对照序列帧数量，再合成预览片，避免播放器带来的误判。',
     '我把渲染改成序列帧了，逐张核对可以看到哪里开始少一帧。'),
    ('群聊拾遗', '把排错记录做成翻页动画', '先画三格分镜，下次分享会只展示最容易出错的那一步。',
     '到了最后一格再掀开检查单，前两格留一点悬念。'),
)


def pinned_sources(repo, revision, directory):
    """Use the commit's exact tracked files, not modified worktree copies."""
    tar_bytes = subprocess.check_output(
        ['git', '-C', str(repo), 'archive', '--format=tar', revision, *SOURCE_FILES],
    )
    with tar_open(fileobj=BytesIO(tar_bytes), mode='r:') as archive:
        for name in SOURCE_FILES:
            member = archive.getmember(name)
            if not member.isfile():
                raise ValueError(f'Expected regular upstream file: {name}')
            target = directory / name
            target.parent.mkdir(exist_ok=True, parents=True)
            target.write_bytes(archive.extractfile(member).read())


def blocked_query(*_args, **_kwargs):
    raise RuntimeError('Live WeChat queries are forbidden in public sample generation')


def upstream_prepare_helpers(source):
    # prompts/render.py imports chat_query at load time, which otherwise brings
    # in the device packages. Only call its pure context/aggregation helpers.
    offline_adapter = ModuleType('chat_query')
    offline_adapter.query_messages = blocked_query
    sys.modules['chat_query'] = offline_adapter
    return runpy.run_path(str(source / 'prompts/render.py'))


def fake_input(period, mode, engine):
    label, days = PERIODS[period]
    mode_label, threshold = MODES[mode]
    span = engine['resolve_date_range'](start_value='2025-06-01', end_value=f'2025-06-{days:02}')
    rows = [[(i*3+h*7+(i+h)%5)%7 if 3 < h < 20 else int((i+h)%5 == 0)
             for h in range(24)] for i in range(days)]
    count = sum(map(sum, rows))
    weights = (19, 16, 14, 11, 10, 9, 7, 6, 5, 3)
    shares = [count * weight // 100 for weight in weights]
    for i in range(count - sum(shares)):
        shares[i] += 1
    # Select speakers deterministically in proportion to their shares.
    rotation = sorted((i / n, member) for member, n in enumerate(shares) for i in range(n))
    msgs = []
    for day, row in enumerate(rows):
        for hour, count in enumerate(row):
            for i in range(count):
                index = len(msgs)
                moment = span.start + timedelta(days=day, hours=hour, minutes=7+3*i)
                member = rotation[index][1]
                msgs.append(dict(timestamp=int(moment.timestamp()), time_str=moment.strftime('%Y-%m-%d %H:%M'),
                                 text=TOPICS[(index+hour)%len(TOPICS)][3], type='1', sender_type='member',
                                 sender=NAMES[member], sender_username=f'demo-member-{member+1:02}'))
    stats = engine['compute_stats'](msgs)
    compressed = engine['build_compressed_context'](
        msgs, stats, raw_message_chars=len(engine['format_messages_text'](msgs)),
        is_group=True, date_range=span, noise_threshold=threshold)
    engine['expanded_context'](compressed, msgs, mode, threshold, False)
    compressed.update(engine['activity_payload'](msgs, span, 'auto', False))
    context = dict(is_group=True, stats=stats, compressed_context=compressed, report_preset=period)
    # Fictional pre-authored editorial fixture, not a real group or model run.
    topic_count = {'standard': 2, 'deep': 3, 'full': 4}[mode]
    report = dict(synthetic=True, header=dict(title=f'【合成样稿】纸飞机工作室 · 群聊{label}',
                  date=f'{span.label} · {mode_label}模式', stats='合成演示', hot_word='导出检查单'),
                  summary=['以下群名、人物、消息均为虚构，仅用于展示群报交付。未连接设备或读取微信。',
                           '从少一帧的导出问题出发，大家把定位和复测步骤写进一张检查单。'],
                  topics=[
                      dict(title=topic[0], time=['09:00', '12:00', '16:00', '20:00'][i], summary=topic[1],
                           detail=topic[2], quotes=[dict(name=NAMES[i], avatar_name=NAMES[i], content=topic[3])])
                      for i, topic in enumerate(TOPICS[:topic_count])
                  ])
    return report, context, span


def png_dimensions(path):
    with path.open('rb') as image:
        header = image.read(24)
    if not header.startswith(PNG_MAGIC + b'\x00\x00\x00\x0dIHDR'):
        raise ValueError(f'Invalid PNG: {path}')
    return struct.unpack('>II', header[-8:])


@contextmanager
def launch_renderer(source, font, font_index):
    """Configure only the font face: upstream lists macOS-only font paths."""
    renderer = runpy.run_path(str(source / 'summary_img.py'))
    main = renderer['main']
    if font:
        from functools import lru_cache
        from PIL import ImageFont
        @lru_cache
        def configured_font(size):
            return ImageFont.truetype(str(font), size, index=font_index)
        main.__globals__['get_font'] = configured_font
    orig_args = sys.argv
    try:
        yield main
    finally:
        sys.argv = orig_args


def render_examples(source, work, font, font_index):
    engine = upstream_prepare_helpers(source)
    for period in PERIODS:
        for mode in MODES:
            working = work / period / mode
            working.mkdir(parents=True)
            draft, context, span = fake_input(period, mode, engine)
            summary, ctx = working / 'summary.json', working / 'context.json'
            summary.write_text(json.dumps(draft, ensure_ascii=False), encoding='utf-8')
            ctx.write_text(json.dumps(context, ensure_ascii=False), encoding='utf-8')
            enhanced = working / 'summary.enriched.json'
            # Same three original render stages as chat-summary-workflow.sh.
            # Explicit --no-avatars prevents this public demo opening local credentials.
            with enhanced.open('wb') as dst:
                subprocess.run([sys.executable, str(source / 'scripts/enrich_summary_json.py'), str(summary)],
                               stdout=dst, check=True)
            subprocess.run([sys.executable, str(source / 'scripts/validate_summary_json.py'), str(enhanced)], check=True)
            with launch_renderer(source, font, font_index) as original_main:
                sys.argv = [str(source / 'summary_img.py'), '--input', str(enhanced),
                            '--output', str(working / 'report.png'), '--no-avatars']
                original_main()
            native = json.loads(enhanced.read_text('utf-8'))
            (working / 'summary.md').write_text(delivery_markdown(native), encoding='utf-8', newline='\n')
            yield period, mode, span, working


def delivery_markdown(native):
    """Document shape observed in an actual task delivery, without copying private content.

    This is the task-level Markdown export, not a claimed upstream CLI output.
    Only the same public fixture used for the PNG and JSON is eligible.
    """
    if native.get('synthetic') is not True or not native['header']['title'].startswith('【合成样稿】'):
        raise ValueError('Refusing to export non-demo content')
    header = native['header']
    meta = native['report_meta']
    topics = native['topics']
    lines = [f"# {header['title']}", '', f"**时间范围：** {header['date']}",
             f"**统计：** {header['stats']}", '',
             '> 公开合成样稿。以下内容和引用均为虚构，未连接微信或读取真实聊天。', '',
             *native['summary'][1:], '']
    for i, topic in enumerate(topics, 1):
        lines += [f"## {i}. {topic['title']}", '', topic['summary'], '', topic['detail'], '']
        for quote in topic['quotes']:
            lines += [f"> {quote['name']}：{quote['content']}（合成引用 {i:02}）", '']
    heatmap = meta.get('activity_heatmap', {})
    days, totals = heatmap.get('days', []), heatmap.get('totals', [])
    if not days:
        days, totals = [header['date'].split(' · ')[0]], [meta['message_count']]
    if len(days) != len(totals) or sum(totals) != meta['message_count']:
        raise ValueError('Document coverage differs from renderer data')
    lines += ['## 你值得回看的线索', '', *[f"- {t['summary']}" for t in topics], '',
              '## 其他讨论与整体气氛', '',
              f"关键词：{header['hot_word']}。以上话题来自同一份演示摘要。", '',
              '## 每日消息量', '', '| 日期 | 消息数 |', '| --- | ---: |']
    lines += [f'| {day} | {total} |' for day, total in zip(days, totals)]
    lines += ['', '## 数据覆盖与核对方式', '',
              f"- 消息共 {meta['message_count']} 条，{meta['sender_count']} 人；分析输入 {meta['analysis_message_count']} 条。",
              f"- 模式：{meta['analysis_mode']}；降噪阈值：{meta['noise_threshold']}；统计日从 {meta['activity_day_start']} 起算。",
              '- 可对照 [分析稿 JSON](summary.json)、[增强 JSON](summary.enriched.json) 和 [长图](report.png)。', '',
              '## 原消息定位', '',
              '演示样稿无微信消息跳转；下表仅索引虚构引用。', '',
              '| 引用 | 话题 | 时间段 |', '| --- | --- | --- |']
    lines += [f"| {i:02} | {t['title']} | {t['time']} |" for i, t in enumerate(topics, 1) if t['quotes']]
    return '\n'.join(lines) + '\n'


def assemble(revision, repo=None, font=None, font_index=0):
    verify = repo is None
    bundles = {period: {} for period in PERIODS}

    def add(period, mode, directory, span=None):
        native = json.loads((directory / 'summary.enriched.json').read_text('utf-8'))
        draft = json.loads((directory / 'summary.json').read_text('utf-8'))
        markdown = (directory / 'summary.md').read_text('utf-8')
        if (draft.get('synthetic') is not True or draft['header']['title'] != native['header']['title']
            or draft['topics'] != native['topics'] or markdown != delivery_markdown(native)):
            raise ValueError(f'Report delivery files are not from the same public fixture: {directory}')
        png = directory / 'report.png'
        files = {name: dict(bytes=(directory / name).stat().st_size,
                            sha256=sha256((directory / name).read_bytes()).hexdigest())
                 for name in ARTIFACTS}
        w, h = png_dimensions(png)
        if (w != 1560 or h <= 0 or native.get('synthetic') is not True):
            raise ValueError(f'Not an original-scale synthetic report: {directory}')
        render_meta = dict(repository=UPSTREAM, revision=revision, renderer='summary_img.py',
                           width=w, height=h)
        result_file = directory / 'receipt.json'
        if verify:
            envelope = json.loads(result_file.read_text('utf-8'))
            if envelope.get('synthetic') is not True or envelope.get('source') != render_meta or envelope.get('files') != files:
                raise ValueError(f'Invalid synthetic provenance: {directory}')
        else:
            start, end = (instant.replace(tzinfo=SHANGHAI).astimezone(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
                          for instant in (span.start, span.end))
            job = plan('wechat-summary', 'public-demo-' + mode, period, start, end, revision)
            receipt = dict(schema='casebook-local-result/v1', job_id=job['job_id'], status='ready',
                           artifact=dict(name=png.name, sha256=sha256(png.read_bytes()).hexdigest(),
                                         bytes=png.stat().st_size))
            envelope = dict(synthetic=True, source=render_meta, job=job, result=receipt, files=files)
            result_file.write_text(json.dumps(envelope, ensure_ascii=False, indent=2), encoding='utf-8')
        verify_artifact(validate_result(envelope['job'], envelope['result']), png)
        meta = native['report_meta']
        hourly = meta['activity_heatmap']['rows'] if 'activity_heatmap' in meta else [
            [point['count'] for point in native['activity']]]
        label, days = PERIODS[period]
        if (envelope['job']['period'] != period or meta['report_preset'] != period or len(hourly) != days
            or any(len(row) != 24 for row in hourly) or sum(map(sum, hourly)) != meta['message_count']
            or meta['analysis_mode'] != mode or meta['noise_threshold'] != MODES[mode][1]):
            raise ValueError(f'Mismatched report data: {directory}')
        preview = dict(title=native['header']['title'], threshold=meta['noise_threshold'], hourly=hourly,
                       summary=dict(messages=meta['message_count'], speakers=meta['sender_count'], days=days))
        bundles[period][mode] = dict(report=preview, draft=draft, enriched=native, markdown=markdown, evidence=envelope)

    if verify:
        for period in PERIODS:
            for mode in MODES:
                add(period, mode, BASE / period / mode)
    else:
        os.environ['TZ'] = 'Asia/Shanghai'
        time.tzset()
        with TemporaryDirectory(prefix='wechat-public-demo-') as tmp:
            work = Path(tmp)
            src = work / 'upstream'
            pinned_sources(repo, revision, src)
            for period, mode, directory_span, directory in render_examples(src, work, font, font_index):
                add(period, mode, directory, directory_span)
                dest = BASE / period / mode
                dest.mkdir(parents=True, exist_ok=True)
                for file in (*ARTIFACTS, 'receipt.json'):
                    (dest / file).write_bytes((directory / file).read_bytes())
                # Retire only the previous demo artifact aliases, never other plugins.
                for name in ('report.html', 'report.md', 'report.json'):
                    (dest / name).unlink(missing_ok=True)
    content = ('// Generated by scripts/sync_wechat_demo.py. Public fixtures only.\n'
               + 'export const WECHAT_DEMOS = ' + json.dumps(bundles, ensure_ascii=False, separators=(',', ':')) + ';\n')
    if verify:
        if MODULE.read_bytes() != content.encode():
            raise ValueError('Generated WeChat demo catalog does not match verified assets')
    else:
        MODULE.write_bytes(content.encode())
    print('Verified 9 original-renderer WeChat samples' if verify else 'Rendered 9 original-renderer WeChat samples')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    flags = parser.add_mutually_exclusive_group(required=True)
    flags.add_argument('--verify', action='store_true', help='Check published files and receipts without rendering')
    flags.add_argument('--upstream', type=Path, help='Local checkout containing the pinned upstream Git revision')
    parser.add_argument('--font', type=Path, help='Optional CJK font override for the native renderer')
    parser.add_argument('--font-index', type=int, default=0, help='Face index for a custom font collection')
    args = parser.parse_args()
    revision = json.loads((ROOT / 'presets/local-environment-v1.json').read_text('utf-8'))['mac']['revision']
    font, font_index = args.font, args.font_index
    if not args.verify and sys.platform != 'darwin' and font is None:
        if not DEFAULT_LINUX_FONT.is_file():
            parser.error('install fonts-noto-cjk or pass a readable CJK font with --font')
        font, font_index = DEFAULT_LINUX_FONT, 2  # Simplified Chinese face in Noto TTC
    assemble(revision, args.upstream, font, font_index)
