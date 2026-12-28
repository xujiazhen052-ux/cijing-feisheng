(function (global) {
  'use strict';

  /* 《词境飞升》公网部署配置 — 已自动连接 Supabase 新加坡云端实验数据库 */
  global.SPIRE_CONFIG = Object.assign({
    deployMode: 'web',
    siteTitle: '词境飞升 · 雅思听读修仙平台',
    telemetry: {
      provider: 'supabase',
      workerEndpoint: '/api/telemetry',
      supabaseUrl: 'https://dkfmkyeexmpvzfnzwbxe.supabase.co',
      supabaseAnonKey: 'sb_publishable_9QbzrA5FOXJ41zrIKEwJjA_JMX9nQrb',
      studyCohort: '2026-ielts-ab',
      autoRandomizeAB: false
    }
  }, global.SPIRE_CONFIG || {});
})(window);
