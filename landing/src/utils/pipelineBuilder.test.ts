import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPipelineOutput,
  formatSimulatedClock,
  isNightWindow,
  validateCustomSkill,
} from './pipelineBuilder';
import { generatePluginArtifacts } from '../data/mockArtifacts';

test('buildPipelineOutput generates report & study CLI commands + shared runtime profile when both are mounted', () => {
  const res = buildPipelineOutput({
    activePlugins: ['casebook', 'video-digest'],
    casebookPeriod: '季',
    videoPreset: 'timeline',
    scaffold: {
      stateIsolation: true,
      cronHosted: true,
      agentEditorial: true,
      deliveryFormat: 'png',
    },
    customSkill: {
      skillName: 'rss-digest',
      cronExpr: '15 9 * * *',
      sourceType: 'rss',
    },
    lang: 'zh',
  });

  assert.equal(res.activeSocketCount, 2);
  assert.match(res.cliCommand, /--period 季/);
  assert.match(res.cliCommand, /--editorial \.\/editorial\.json/);
  assert.match(res.cliCommand, /study pipeline .* --preset timeline/);
  assert.match(res.cronCommand, /report_cron\.py/);
  assert.match(res.profileJson, /"whisper": "\/abs\/tools\/whisper"/);
  assert.match(res.profileJson, /"bili": "\/abs\/tools\/bili"/);
  assert.equal(res.isValidCustomSkill, true);
});

test('buildPipelineOutput handles empty plugin list safely', () => {
  const res = buildPipelineOutput({
    activePlugins: [],
    casebookPeriod: '日',
    videoPreset: 'mindmap',
    scaffold: {
      stateIsolation: false,
      cronHosted: false,
      agentEditorial: false,
      deliveryFormat: 'html',
    },
    customSkill: {
      skillName: 'rss-digest',
      cronExpr: '15 9 * * *',
      sourceType: 'rss',
    },
    lang: 'en',
  });

  assert.equal(res.activeSocketCount, 0);
  assert.match(res.cliCommand, /casebook\.py .* doctor/);
  assert.equal(res.cronCommand, '');
});

test('validateCustomSkill rejects invalid skill IDs and malformed cron expressions', () => {
  const badName = validateCustomSkill(
    { skillName: 'Bad Skill!', cronExpr: '0 8 * * *', sourceType: 'rss' },
    'zh'
  );
  assert.equal(badName.valid, false);
  assert.ok(badName.hint);

  const badCron = validateCustomSkill(
    { skillName: 'rss-digest', cronExpr: '0 8 *', sourceType: 'webhook' },
    'en'
  );
  assert.equal(badCron.valid, false);
  assert.ok(badCron.hint);

  const good = validateCustomSkill(
    { skillName: 'rss-digest', cronExpr: '30 8 * * *', sourceType: 'rss' },
    'zh'
  );
  assert.equal(good.valid, true);
  assert.equal(good.hint, null);
});

test('clock helpers format 24h time and detect night window accurately', () => {
  assert.equal(formatSimulatedClock(510), '08:30');
  assert.equal(formatSimulatedClock(1445), '00:05');
  assert.equal(isNightWindow(22 * 60), true);
  assert.equal(isNightWindow(4 * 60), true);
  assert.equal(isNightWindow(12 * 60), false);
});

import {
  clampOffset2D,
  computeAdaptiveExpandLayout,
  computeEdgeGapToCore,
  computePullDamping,
  computeThresholdStep,
  CONNECT_LOCK_HOLD_MS,
  CORD_SNAP_HOLD_MS,
  DEFAULT_PLUGIN_DOCK_SIDES,
  DEFAULT_PLUGIN_OFFSETS,
  getMagneticDockOffset,
  getUnpluggedEjectOffset,
  getUsbCompactDimensions,
  getUsbFlushDockOffset,
  isPointInDropZone,
  resolveDockSide,
  resolvePluginDrop,
  USB_COMPACT_HEIGHT,
  USB_COMPACT_WIDTH,
  USB_FLUSH_GAP,
  USB_VERTICAL_COMPACT_HEIGHT,
  USB_VERTICAL_COMPACT_WIDTH,
} from './dragDropHelpers';

test('isPointInDropZone detects inside/outside drop zone with padding', () => {
  const rect = { left: 400, top: 200, right: 800, bottom: 500 };
  assert.equal(isPointInDropZone(600, 350, rect), true);
  assert.equal(isPointInDropZone(385, 200, rect, 18), true);
  assert.equal(isPointInDropZone(350, 200, rect, 18), false);
});

test('clampOffset2D keeps dragged modules within 2D studio bounds', () => {
  assert.deepEqual(clampOffset2D({ x: 800, y: -400 }, 520, 260), { x: 520, y: -260 });
  assert.deepEqual(clampOffset2D({ x: -120, y: 80 }, 520, 260), { x: -120, y: 80 });
});

test('resolvePluginDrop mounts inside core, keeps mounted on nearby move, and ejects far away', () => {
  const mounted = resolvePluginDrop(['casebook'], 'video-digest', true, false, 40);
  assert.equal(mounted.changed, true);
  assert.deepEqual(mounted.nextPlugins, ['casebook', 'video-digest']);

  const repositioned = resolvePluginDrop(['casebook', 'video-digest'], 'video-digest', false, true, 360);
  assert.equal(repositioned.changed, false);
  assert.deepEqual(repositioned.nextPlugins, ['casebook', 'video-digest']);

  const ejected = resolvePluginDrop(['casebook', 'video-digest'], 'video-digest', false, true, 540);
  assert.equal(ejected.changed, true);
  assert.deepEqual(ejected.nextPlugins, ['casebook']);
});

test('computeEdgeGapToCore and getMagneticDockOffset compute socket gap and dock side', () => {
  assert.equal(computeEdgeGapToCore({ x: -468, y: 0 }, 262, 136), 70);
  assert.ok(computeEdgeGapToCore({ x: -300, y: 0 }, 262, 136) < 0);
  assert.deepEqual(getMagneticDockOffset({ x: -320, y: 50 }, { x: -468, y: 0 }, 446), {
    x: -446,
    y: 50,
  });
});

test('resolveDockSide and getUsbFlushDockOffset rotate USB 90deg on top/bottom and seat flush on all 4 edges', () => {
  assert.equal(resolveDockSide({ x: -360, y: 20 }, 280, 190, 0), 'left');
  assert.equal(resolveDockSide({ x: 360, y: -30 }, 280, 190, 0), 'right');
  assert.equal(resolveDockSide({ x: 20, y: 260 }, 280, 190, 0), 'bottom');
  assert.equal(resolveDockSide({ x: -15, y: -250 }, 280, 190, 0), 'top');

  const horizDims = getUsbCompactDimensions('left');
  const vertDims = getUsbCompactDimensions('bottom');
  assert.ok(horizDims.width > horizDims.height);
  assert.ok(vertDims.height > vertDims.width);
  assert.equal(vertDims.width, USB_VERTICAL_COMPACT_WIDTH);
  assert.equal(vertDims.height, USB_VERTICAL_COMPACT_HEIGHT);

  const leftFlush = getUsbFlushDockOffset({ x: -420, y: 24 }, 'left', 280, 190, 0, horizDims.width / 2, horizDims.height / 2);
  assert.equal(leftFlush.x, -(280 + horizDims.width / 2 + USB_FLUSH_GAP));
  assert.equal(leftFlush.y, 24);

  const bottomFlush = getUsbFlushDockOffset({ x: 40, y: 310 }, 'bottom', 280, 190, 0, vertDims.width / 2, vertDims.height / 2);
  assert.equal(bottomFlush.x, 40);
  assert.equal(bottomFlush.y, 190 + vertDims.height / 2 + USB_FLUSH_GAP);

  const ejected = getUnpluggedEjectOffset(leftFlush, 'left', 58);
  assert.equal(ejected.x, leftFlush.x - 58);
});

test('all three plugins default to right dock side stacked cleanly without overlap', () => {
  assert.deepEqual(DEFAULT_PLUGIN_DOCK_SIDES, {
    casebook: 'right',
    'video-digest': 'right',
    'github-daily': 'right',
  });
  assert.equal(DEFAULT_PLUGIN_OFFSETS.casebook.x, DEFAULT_PLUGIN_OFFSETS['video-digest'].x);
  assert.equal(DEFAULT_PLUGIN_OFFSETS['video-digest'].x, DEFAULT_PLUGIN_OFFSETS['github-daily'].x);
  assert.ok(DEFAULT_PLUGIN_OFFSETS.casebook.x > 0);
  const gapTopMid = DEFAULT_PLUGIN_OFFSETS['video-digest'].y - DEFAULT_PLUGIN_OFFSETS.casebook.y;
  const gapMidBottom = DEFAULT_PLUGIN_OFFSETS['github-daily'].y - DEFAULT_PLUGIN_OFFSETS['video-digest'].y;
  assert.ok(gapTopMid > USB_COMPACT_HEIGHT);
  assert.ok(gapMidBottom > USB_COMPACT_HEIGHT);
  assert.ok(USB_COMPACT_WIDTH >= 180 && USB_COMPACT_HEIGHT >= 68);
});

test('computePullDamping resists outward pulling and detects distance threshold', () => {
  const flushX = -(280 + 86 + USB_FLUSH_GAP);
  const gentle = computePullDamping({ x: flushX - 24, y: 0 }, 'left', 280, 190, 0, 86, 30, 56);
  assert.equal(gentle.exceedsDistance, false);
  assert.ok(gentle.outwardPullPx === 24);
  assert.ok(flushX - gentle.dampedOffset.x < 24); // damped smaller than raw pull

  const hard = computePullDamping({ x: flushX - 72, y: 0 }, 'left', 280, 190, 0, 86, 30, 56);
  assert.equal(hard.exceedsDistance, true);
  assert.equal(hard.strainRatio, 1);

  assert.ok(CONNECT_LOCK_HOLD_MS > 0 && CORD_SNAP_HOLD_MS > CONNECT_LOCK_HOLD_MS);
  assert.equal(computeThresholdStep(0, 4), 0);
  assert.equal(computeThresholdStep(0.24, 4), 0);
  assert.equal(computeThresholdStep(0.3, 4), 1);
  assert.equal(computeThresholdStep(0.6, 4), 2);
  assert.equal(computeThresholdStep(1.2, 4), 3);
});

test('computeAdaptiveExpandLayout expands away from Core on all 4 sides without overlap', () => {
  const wideLeft = computeAdaptiveExpandLayout({
    dockSide: 'left',
    compactOffset: { x: -361, y: 0 },
    compactWidth: 142,
    compactHeight: 48,
    expandedWidth: 288,
    expandedHeight: 300,
    coreHalfWidth: 280,
    stageWidth: 1440,
    stageHeight: 820,
  });
  assert.equal(wideLeft.coreNudgeX, 0);
  assert.equal(wideLeft.expandedWidth, 288);
  // Right edge of expanded card stays pinned at dock edge (-361 + 71 = -290)
  assert.equal(wideLeft.renderOffset.x + wideLeft.expandedWidth / 2, -290);

  const bottomCompactY = 200 + USB_VERTICAL_COMPACT_HEIGHT / 2 + USB_FLUSH_GAP;
  const bottomExpanded = computeAdaptiveExpandLayout({
    dockSide: 'bottom',
    compactOffset: { x: 0, y: bottomCompactY },
    coreHalfWidth: 300,
    coreHalfHeight: 200,
    stageWidth: 1440,
    stageHeight: 848,
  });
  assert.equal(bottomExpanded.landscape, true);
  const expandedTop = bottomExpanded.renderOffset.y - bottomExpanded.expandedHeight / 2;
  const coreBottom = 200 + bottomExpanded.coreNudgeY;
  assert.ok(expandedTop >= coreBottom + USB_FLUSH_GAP);
  assert.ok(bottomExpanded.renderOffset.y + bottomExpanded.expandedHeight / 2 <= 424 - 14);

  const narrowLeft = computeAdaptiveExpandLayout({
    dockSide: 'left',
    compactOffset: { x: -351, y: 0 },
    compactWidth: 142,
    compactHeight: 48,
    expandedWidth: 288,
    expandedHeight: 300,
    coreHalfWidth: 270,
    stageWidth: 1024,
    stageHeight: 760,
  });
  assert.ok(narrowLeft.coreNudgeX > 0);
  assert.equal(narrowLeft.collapseOpposite, true);
});

import {
  getEngagedGearZone,
  getGearTrainState,
  getStopMotionIntervalMs,
  getStopMotionPose,
  resolveDuckMood,
  TOTAL_STOP_MOTION_FRAMES,
} from './stopMotionMascot';

test('stopMotionMascot cycles 8 cel frames cleanly and accelerates in turbo mood', () => {
  const f0 = getStopMotionPose(0, 'cruise');
  const f8 = getStopMotionPose(TOTAL_STOP_MOTION_FRAMES, 'cruise');
  assert.equal(f0.frameIndex, 0);
  assert.equal(f8.frameIndex, 0);
  assert.equal(f0.wheelDeg, 0);

  const f1Turbo = getStopMotionPose(1, 'turbo');
  const f1Cruise = getStopMotionPose(1, 'cruise');
  assert.ok(Math.abs(f1Turbo.bodyTy) > Math.abs(f1Cruise.bodyTy));
  assert.equal(typeof f1Turbo.glintShift, 'number');
  assert.ok(Math.abs(f1Turbo.claspDy) >= Math.abs(f1Cruise.claspDy));
  assert.ok(getStopMotionIntervalMs('turbo') < getStopMotionIntervalMs('cruise'));

  assert.equal(
    resolveDuckMood({
      mountedCount: 2,
      boosted: true,
      honking: false,
      speedMode: '1x',
      isNight: false,
      isRunning: false,
    }),
    'turbo'
  );
  assert.equal(
    resolveDuckMood({
      mountedCount: 0,
      boosted: false,
      honking: false,
      speedMode: '1x',
      isNight: false,
      isRunning: false,
    }),
    'idle'
  );
});

test('gear train counters left gear with flywheel, tracks hover/steer zones, and scales up in turbo', () => {
  assert.equal(getEngagedGearZone(-24, null), 'left');
  assert.equal(getEngagedGearZone(24, null), 'right');
  assert.equal(getEngagedGearZone(-24, 'right'), 'right');

  const cruiseGear = getGearTrainState({
    pose: getStopMotionPose(1, 'cruise'),
    mood: 'cruise',
    steerX: -20,
    hoveredGear: null,
    hasCasebook: true,
    hasVideo: true,
  });
  assert.equal(cruiseGear.engagedZone, 'left');
  assert.equal(cruiseGear.isPowerStroke, true);
  assert.ok(cruiseGear.flywheelDeg > 0);
  assert.ok(cruiseGear.leftGearDeg < 0);

  const turboGear = getGearTrainState({
    pose: getStopMotionPose(1, 'turbo'),
    mood: 'turbo',
    steerX: 0,
    hoveredGear: null,
    hasCasebook: true,
    hasVideo: true,
  });
  assert.ok(turboGear.flywheelDeg > cruiseGear.flywheelDeg);
});

import { compileAgentPrompt, getAgentAdapter } from './agentPipeline';

test('compileAgentPrompt routes install, Bilibili cron reports, and video digests for any CLI agent', () => {
  const dotInstall = compileAgentPrompt({
    agentId: 'dot',
    customAgentName: '',
    promptText: '安装 scroll-casebook 并体检环境',
    currentPlugins: [],
    currentPeriod: '日',
    currentVideoPreset: 'timeline',
    lang: 'zh',
  });
  assert.equal(dotInstall.intent, 'install');
  assert.deepEqual(dotInstall.targetPlugins, ['casebook', 'video-digest', 'github-daily']);
  assert.equal(dotInstall.installSteps.length, 6);
  assert.match(dotInstall.wrappedCli, /casebook\.py doctor/);

  const codexTask = compileAgentPrompt({
    agentId: 'codex',
    customAgentName: '',
    promptText: '提取 BV1xxx 字幕并生成思维导图',
    currentPlugins: [],
    currentPeriod: '季',
    currentVideoPreset: 'timeline',
    lang: 'zh',
  });
  assert.equal(codexTask.intent, 'task');
  assert.equal(codexTask.detectedVideoPreset, 'mindmap');
  assert.ok(codexTask.targetPlugins.includes('video-digest'));
  assert.match(codexTask.wrappedCli, /^codex exec --full-auto/);

  const customRunner = compileAgentPrompt({
    agentId: 'custom',
    customAgentName: 'MyOpenClaw',
    promptText: '每天 08:30 帮我出季报 PNG 并开启 24h 托管',
    currentPlugins: [],
    currentPeriod: '日',
    currentVideoPreset: 'timeline',
    lang: 'zh',
  });
  assert.equal(customRunner.detectedPeriod, '季');
  assert.equal(customRunner.enableCron, true);
  assert.match(customRunner.wrappedCli, /^myopenclaw run --/);
  assert.equal(getAgentAdapter('grokbot').cronCapable, true);

  const blenderTask = compileAgentPrompt({
    agentId: 'dot',
    customAgentName: '',
    promptText: '本地调用 Blender 按 Goal 复刻这个 3D 场景',
    currentPlugins: [],
    currentPeriod: '季',
    currentVideoPreset: 'timeline',
    lang: 'zh',
  });
  assert.equal(blenderTask.detectedVideoPreset, 'blender');
  assert.match(blenderTask.wrappedCli, /--preset blender --ensure-tool blender --goal-threshold 88/);
});

test('buildPipelineOutput emits local Blender and Goal loop flags when blender preset is selected', () => {
  const res = buildPipelineOutput({
    activePlugins: ['video-digest'],
    casebookPeriod: '季',
    videoPreset: 'blender',
    scaffold: {
      stateIsolation: true,
      cronHosted: false,
      agentEditorial: true,
      deliveryFormat: 'html',
    },
    customSkill: {
      skillName: 'rss-digest',
      cronExpr: '15 9 * * *',
      sourceType: 'rss',
    },
    lang: 'zh',
  });
  assert.match(res.cliCommand, /--preset blender --ensure-tool blender --goal-threshold 88/);
  assert.match(res.executionLog.join('\n'), /Goal/);
});

test('generatePluginArtifacts produces genuine synced Stage 1 + Stage 2 artifacts for Casebook & Video Digest', () => {
  const cb = generatePluginArtifacts({
    pluginId: 'casebook',
    casebookPeriod: '季',
    videoPreset: 'timeline',
    lang: 'zh',
  });
  assert.equal(cb.items.length, 5);
  assert.deepEqual(
    cb.items.map((i) => i.format),
    ['png', 'html', 'md', 'json', 'json']
  );
  assert.equal(cb.items[0].stage, 'deliverable');
  assert.equal(cb.items[0].assetUrl, '/skill-media/casebook/quarterly/report.png');
  assert.match(cb.items[1].htmlSource, /<!doctype html>/);
  assert.match(cb.items[1].htmlSource, /<script id="report-data"/);
  assert.match(cb.items[1].htmlSource, /yancongya\/scroll-casebook/);
  assert.match(cb.items[2].mdSource, /# B 站季度手账/);
  assert.match(cb.items[2].mdSource, /## 分区与关键词/);
  assert.equal(cb.items[3].jsonPayload.schema, 'bili-export/v1');
  assert.equal(cb.items[4].stage, 'retrieval');
  assert.equal(cb.items[4].assetUrl, '/skill-media/casebook/snapshot-excerpt.json');

  const vd = generatePluginArtifacts({
    pluginId: 'video-digest',
    casebookPeriod: '季',
    videoPreset: 'blender',
    lang: 'zh',
  });
  assert.equal(vd.items.length, 9);
  assert.deepEqual(
    vd.items.map((i) => i.format),
    ['png', 'html', 'md', 'json', 'video', 'audio', 'captions', 'frames', 'json']
  );
  assert.equal(vd.items[0].assetUrl, '/skill-media/study/course/blender/lesson-long.png');
  assert.match(vd.items[1].htmlSource, /toon-face-threshold/);
  assert.match(vd.items[1].htmlSource, /yancongya\/scroll-casebook/);
  assert.equal(vd.items[3].jsonPayload.schema, 'casebook-blender-verification/v1');
  assert.equal(vd.items[4].stage, 'retrieval');
  assert.equal(vd.items[4].videoMeta?.url, '/skill-media/study/capture/item-01/video.mp4');
  assert.equal(vd.items[5].audioMeta?.url, '/skill-media/study/capture/item-01/audio.wav');
  assert.ok((vd.items[6].captionsMeta?.cues.length ?? 0) >= 3);
  assert.equal(vd.items[7].framesMeta?.contactSheetUrl, '/skill-media/study/capture/contact-sheet.png');
  assert.ok((vd.items[7].framesMeta?.frames.length ?? 0) >= 5);

  const vdAuto = generatePluginArtifacts({
    pluginId: 'video-digest',
    casebookPeriod: '季',
    videoPreset: 'auto',
    lang: 'zh',
  });
  assert.equal(vdAuto.items.length, 9);
  assert.equal(vdAuto.items[0].assetUrl, '/skill-media/study/course/auto/lesson-long.png');
  const deliveryPayload = vdAuto.items[3].jsonPayload as {
    delivery_manifest?: { schema?: string };
    lesson?: { preset?: string; auto_routing?: { selected_profile?: string } };
  };
  assert.equal(deliveryPayload.delivery_manifest?.schema, 'casebook-study-delivery/v1');
  assert.equal(deliveryPayload.lesson?.preset, 'practical');
  assert.equal(deliveryPayload.lesson?.auto_routing?.selected_profile, 'practical');
});

test('autonomous auto preset emits --preset auto CLI and agent prompt routing', () => {
  const autoPipe = buildPipelineOutput({
    activePlugins: ['video-digest'],
    casebookPeriod: '季',
    videoPreset: 'auto',
    scaffold: {
      stateIsolation: true,
      cronHosted: false,
      agentEditorial: true,
      deliveryFormat: 'html',
    },
    customSkill: {
      skillName: 'rss-digest',
      cronExpr: '15 9 * * *',
      sourceType: 'rss',
    },
    lang: 'zh',
  });
  assert.match(autoPipe.cliCommand, /study pipeline .* --preset auto/);
  assert.match(autoPipe.executionLog.join('\n'), /自主判型/);

  const compiledAuto = compileAgentPrompt({
    agentId: 'dot',
    customAgentName: '',
    promptText: '自主判型总结这个 BV14K421v7r 视频',
    currentPlugins: [],
    currentPeriod: '季',
    currentVideoPreset: 'timeline',
    lang: 'zh',
  });
  assert.equal(compiledAuto.detectedVideoPreset, 'auto');
  assert.match(compiledAuto.wrappedCli, /--preset auto/);
});

test('github-daily routes CLI focus presets, agent prompts, and synced obsidian artifacts', () => {
  const pipe = buildPipelineOutput({
    activePlugins: ['casebook', 'video-digest', 'github-daily'],
    casebookPeriod: '季',
    videoPreset: 'timeline',
    githubFocus: 'radar',
    scaffold: {
      stateIsolation: true,
      cronHosted: true,
      agentEditorial: true,
      deliveryFormat: 'png',
    },
    customSkill: {
      skillName: 'rss-digest',
      cronExpr: '15 9 * * *',
      sourceType: 'rss',
    },
    lang: 'zh',
  });
  assert.equal(pipe.activeSocketCount, 3);
  assert.match(pipe.cliCommand, /github daily .* --focus radar/);
  assert.match(pipe.profileJson, /"gh": "\/abs\/tools\/gh"/);

  const compiledGh = compileAgentPrompt({
    agentId: 'codex',
    customAgentName: '',
    promptText: '帮我整理今天 GitHub PR 队列和昨日活动热力图',
    currentPlugins: [],
    currentPeriod: '季',
    currentVideoPreset: 'timeline',
    currentGithubFocus: 'inbox',
    lang: 'zh',
  });
  assert.ok(compiledGh.targetPlugins.includes('github-daily'));
  assert.match(compiledGh.wrappedCli, /github daily --focus (inbox|activity)/);

  const ghBatch = generatePluginArtifacts({
    pluginId: 'github-daily',
    casebookPeriod: '季',
    videoPreset: 'timeline',
    githubFocus: 'inbox',
    lang: 'zh',
  });
  assert.equal(ghBatch.items.length, 5);
  assert.deepEqual(
    ghBatch.items.map((i) => i.format),
    ['png', 'html', 'md', 'json', 'json']
  );
  assert.equal(ghBatch.items[0].assetUrl, '/skill-media/github/inbox/github-daily-inbox.png');
  assert.match(ghBatch.items[1].htmlSource, /--base:#0b0e12/);
  assert.match(ghBatch.items[1].htmlSource, /@yancongya/);
  assert.match(ghBatch.items[1].htmlSource, /yancongya\/scroll-casebook/);
  assert.match(ghBatch.items[2].mdSource, /schema: github-daily\/v1/);
  assert.equal(ghBatch.items[3].jsonPayload.schema, 'github-daily/v1');
  assert.equal(ghBatch.items[4].stage, 'retrieval');
  assert.equal(ghBatch.items[4].jsonPayload.schema, 'github-daily-capture/v1');
});

