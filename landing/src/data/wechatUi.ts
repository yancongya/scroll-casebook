import type { WechatMode, WechatPeriod } from './mockArtifacts';

export interface WechatOptions {
  period: WechatPeriod;
  mode: WechatMode;
  online: boolean;
}

export type WechatRunState = 'idle' | 'running' | 'ready' | 'blocked';

export const DEFAULT_WECHAT_OPTIONS: WechatOptions = {
  period: 'weekly',
  mode: 'standard',
  online: true,
};
