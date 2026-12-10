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
  computeEdgeGapToCore,
  getMagneticDockOffset,
  isPointInDropZone,
  resolvePluginDrop,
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
  assert.deepEqual(dotInstall.targetPlugins, ['casebook', 'video-digest']);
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

test('generatePluginArtifacts produces realistic PNG, HTML, MD, and JSON previews for Casebook & Video Digest', () => {
  const cb = generatePluginArtifacts({
    pluginId: 'casebook',
    casebookPeriod: '季',
    videoPreset: 'timeline',
    lang: 'zh',
  });
  assert.equal(cb.items.length, 4);
  assert.deepEqual(
    cb.items.map((i) => i.format),
    ['png', 'html', 'md', 'json']
  );
  assert.equal(cb.items[0].pngSpec?.kind, 'casebook-real-sheet');
  assert.match(cb.items[1].htmlSource, /<!doctype html>/);
  assert.match(cb.items[1].htmlSource, /<script id="report-data"/);
  assert.match(cb.items[2].mdSource, /# B 站季度手账/);
  assert.match(cb.items[2].mdSource, /## 分区与关键词/);
  assert.equal(cb.items[3].jsonPayload.schema, 'bili-export/v1');

  const vd = generatePluginArtifacts({
    pluginId: 'video-digest',
    casebookPeriod: '季',
    videoPreset: 'blender',
    lang: 'zh',
  });
  assert.equal(vd.items.length, 4);
  assert.equal(vd.items[0].pngSpec?.kind, 'blender-render');
  assert.equal(vd.items[3].jsonPayload.schema, 'blender-goal-report/v1');
});
