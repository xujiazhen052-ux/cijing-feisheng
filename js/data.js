(function (global) {
  'use strict';

  /* ==================== 9 Chinese Xianxia Cultivation Realms (修为境界体系) ==================== */
  /* Higher realms bring modest道基 perks while summoning heavier Heavenly Tribulations (tribulationScale),
     ensuring mistakes always carry meaningful combat risk even for veteran players. */
  const REALMS = [
    { id: 0, name: '炼气初期', major: '炼气期', minXp: 0,    nextXp: 80,   bandHint: 'Band 5.0',  hpBonus: 0,  atkBonus: 0, tribulationScale: 1.00, quote: '引气入体，听音辨字初入门径' },
    { id: 1, name: '炼气圆满', major: '炼气期', minXp: 80,   nextXp: 180,  bandHint: 'Band 5.5',  hpBonus: 3,  atkBonus: 1, tribulationScale: 1.06, quote: '灵气充盈，拼写复数不再疏漏' },
    { id: 2, name: '筑基初期', major: '筑基期', minXp: 180,  nextXp: 320,  bandHint: 'Band 5.5+', hpBonus: 6,  atkBonus: 2, tribulationScale: 1.13, quote: '道基初稳，一眼识破干扰陷阱' },
    { id: 3, name: '筑基圆满', major: '筑基期', minXp: 320,  nextXp: 500,  bandHint: 'Band 6.0',  hpBonus: 9,  atkBonus: 3, tribulationScale: 1.20, quote: '神识清明，听读稳过六分生死线' },
    { id: 4, name: '金丹初成', major: '金丹期', minXp: 500,  nextXp: 740,  bandHint: 'Band 6.5',  hpBonus: 12, atkBonus: 4, tribulationScale: 1.28, quote: '大道金丹，同义替换信手拈来' },
    { id: 5, name: '元婴出窍', major: '元婴期', minXp: 740,  nextXp: 1050, bandHint: 'Band 7.0',  hpBonus: 15, atkBonus: 5, tribulationScale: 1.36, quote: '神游万卷，长难句间直指核心' },
    { id: 6, name: '化神入微', major: '化神期', minXp: 1050, nextXp: 1450, bandHint: 'Band 7.5',  hpBonus: 18, atkBonus: 6, tribulationScale: 1.45, quote: '返璞归真，盲听速读皆如掌纹' },
    { id: 7, name: '炼虚合道', major: '炼虚期', minXp: 1450, nextXp: 1950, bandHint: 'Band 8.0',  hpBonus: 21, atkBonus: 7, tribulationScale: 1.54, quote: '剑意通玄，真题套路一览无余' },
    { id: 8, name: '大乘飞升', major: '大乘期', minXp: 1950, nextXp: 9999, bandHint: 'Band 8.5+', hpBonus: 24, atkBonus: 8, tribulationScale: 1.64, quote: '词境圆满，白日飞升直登九霄' }
  ];

  /* ==================== 16 Xianxia Cultivation Arts (仙法剑诀卡牌) ==================== */
  const CARDS = {
    strike_focus: {
      id: 'strike_focus', name: '青霜剑诀', en: 'Jade Frost Blade', cost: 1, type: 'attack', rarity: 'starter', skillTag: '剑诀', art: 'sword',
      desc: '本回合答对额外造成 +10 剑气伤害。',
      upName: '青霜剑诀+', upDesc: '本回合答对额外造成 +16 剑气伤害。',
      effect: { bonusDmg: 10 }, upEffect: { bonusDmg: 16 }
    },
    grammar_wall: {
      id: 'grammar_wall', name: '玄玉护体', en: 'Jade Aegis Art', cost: 1, type: 'defense', rarity: 'starter', skillTag: '护体', art: 'shield',
      desc: '立即凝聚 10 点护体灵盾。',
      upName: '玄玉护体+', upDesc: '立即凝聚 15 点护体灵盾。',
      effect: { shield: 10 }, upEffect: { shield: 15 }
    },
    keyword_scan: {
      id: 'keyword_scan', name: '破妄天眼', en: 'Clarity Insight', cost: 1, type: 'tactic', rarity: 'starter', skillTag: '神通', art: 'eye',
      desc: '洞察本题线索（证据句/排错/首尾字母），摸 1 张仙法牌。',
      upName: '破妄天眼+', upDesc: '洞察本题线索，获 5 护盾并摸 1 张仙法牌。',
      effect: { revealHint: true, draw: 1 }, upEffect: { revealHint: true, shield: 5, draw: 1 }
    },
    echo_rewind: {
      id: 'echo_rewind', name: '回音慢诀', en: 'Still Echo Chant', cost: 0, type: 'tactic', rarity: 'common', skillTag: '听音', art: 'wave',
      desc: '0 灵力：0.78× 慢放灵音，获 6 护盾，本回合听力 +8 伤害。',
      upName: '回音慢诀+', upDesc: '0 灵力：0.78× 慢放并揭示线索，获 9 护盾，听力 +12 伤。',
      effect: { slowAudio: true, shield: 6, listenBonus: 8 }, upEffect: { slowAudio: true, revealHint: true, shield: 9, listenBonus: 12 }
    },
    double_strike: {
      id: 'double_strike', name: '两仪双剑', en: 'Twin Lotus Blades', cost: 2, type: 'attack', rarity: 'rare', skillTag: '爆发', art: 'twin',
      desc: '本回合答对连斩 2 剑，并对心魔施加 2 回合【破绽】(+50% 受伤)。',
      upName: '两仪双剑+', upDesc: '本回合答对连斩 2 剑（每剑 +6 伤），施加 2 回合【破绽】。',
      effect: { hitCount: 2, applyVulnerable: 2 }, upEffect: { hitCount: 2, bonusDmg: 6, applyVulnerable: 2 }
    },
    paraphrase_pierce: {
      id: 'paraphrase_pierce', name: '同义穿云', en: 'Cloud Piercer', cost: 1, type: 'attack', rarity: 'common', skillTag: '阅读', art: 'prism',
      desc: '无视敌盾！本回合答对额外 +12 穿甲剑气并施加 1 回合【破绽】。',
      upName: '同义穿云+', upDesc: '无视敌盾！本回合答对额外 +18 穿甲剑气并施加 2 回合【破绽】。',
      effect: { pierce: true, bonusDmg: 12, applyVulnerable: 1 }, upEffect: { pierce: true, bonusDmg: 18, applyVulnerable: 2 }
    },
    blind_gambit: {
      id: 'blind_gambit', name: '破釜问道', en: 'Ascetic Gamble', cost: 1, type: 'attack', rarity: 'rare', skillTag: '险道', art: 'flame',
      desc: '以心问道！答对伤害翻倍（×2）并得 +15 灵石与 +8 修为；答错自损 4 气血。',
      upName: '破釜问道+', upDesc: '以心问道！答对伤害 ×2.3、+22 灵石、+12 修为；答错自损 3 气血。',
      effect: { dmgMult: 2.0, goldOnHit: 15, xpBonus: 8, selfRiskHp: 4 }, upEffect: { dmgMult: 2.3, goldOnHit: 22, xpBonus: 12, selfRiskHp: 3 }
    },
    evidence_verdict: {
      id: 'evidence_verdict', name: '铁证天雷', en: 'Verdict Thunder', cost: 1, type: 'attack', rarity: 'common', skillTag: '阅读', art: 'scale',
      desc: '本回合触发暴击（举证/破盾/盲听）追加 +20 天雷伤并回 5 气血。',
      upName: '铁证天雷+', upDesc: '本回合触发暴击追加 +28 天雷伤并回 8 气血。',
      effect: { critBonus: 20, healOnCrit: 5 }, upEffect: { critBonus: 28, healOnCrit: 8 }
    },
    counter_aegis: {
      id: 'counter_aegis', name: '太极反震', en: 'Taiji Reflection', cost: 1, type: 'defense', rarity: 'common', skillTag: '护体', art: 'aegis',
      desc: '获 12 护盾；本回合答对后将当前护盾的 60% 化作反震剑气！',
      upName: '太极反震+', upDesc: '获 16 护盾；本回合答对后将当前护盾的 85% 化作反震剑气！',
      effect: { shield: 12, shieldSlamRatio: 0.6 }, upEffect: { shield: 16, shieldSlamRatio: 0.85 }
    },
    combo_surge: {
      id: 'combo_surge', name: '连霄剑潮', en: 'Cascade Surge', cost: 1, type: 'attack', rarity: 'rare', skillTag: '连击', art: 'bolt',
      desc: '答对追加【当前连击 × 8 + 8】剑气伤，并摸 1 张牌。',
      upName: '连霄剑潮+', upDesc: '答对追加【当前连击 × 11 + 10】剑气伤，并摸 1 张牌。',
      effect: { comboScale: 8, bonusDmg: 8, draw: 1 }, upEffect: { comboScale: 11, bonusDmg: 10, draw: 1 }
    },
    quick_notes: {
      id: 'quick_notes', name: '灵犀顿悟', en: 'Sudden Insight', cost: 0, type: 'tactic', rarity: 'common', skillTag: '过牌', art: 'quill',
      desc: '0 灵力：摸 2 张牌；若当前连击 ≥ 2，回复 +1 灵力。',
      upName: '灵犀顿悟+', upDesc: '0 灵力：摸 2 张牌并回复 +1 灵力。',
      effect: { draw: 2, energyIfCombo: 1 }, upEffect: { draw: 2, gainEnergy: 1 }
    },
    scholar_greed: {
      id: 'scholar_greed', name: '点石成金', en: 'Spirit Harvest', cost: 1, type: 'tactic', rarity: 'common', skillTag: '聚灵', art: 'coin',
      desc: '获 6 护盾；答对额外采集 +25 灵石、+8 修为与 +8 伤害。',
      upName: '点石成金+', upDesc: '获 9 护盾；答对额外采集 +38 灵石、+12 修为与 +12 伤害。',
      effect: { shield: 6, goldOnHit: 25, xpBonus: 8, bonusDmg: 8 }, upEffect: { shield: 9, goldOnHit: 38, xpBonus: 12, bonusDmg: 12 }
    },
    calm_tea: {
      id: 'calm_tea', name: '青莲清心', en: 'Lotus Calm', cost: 1, type: 'defense', rarity: 'common', skillTag: '调息', art: 'tea',
      desc: '调息回复 6 气血、获 8 护盾，并驱散自身心神紊乱（虚弱）。',
      upName: '青莲清心+', upDesc: '回复 10 气血、获 12 护盾、驱散虚弱并摸 1 张牌。',
      effect: { heal: 6, shield: 8, cleanse: true }, upEffect: { heal: 10, shield: 12, cleanse: true, draw: 1 }
    },
    band_ascension: {
      id: 'band_ascension', name: '九霄真言', en: 'Celestial Decree', cost: 2, type: 'power', rarity: 'legendary', skillTag: '天阶', art: 'crown',
      desc: '天阶仙法：+1 灵力、14 护盾、施加 2 回合【破绽】并开启天眼洞察！',
      upName: '九霄真言+', upDesc: '天阶仙法：+2 灵力、20 护盾、3 回合【破绽】、天眼洞察与 +12 伤！',
      effect: { gainEnergy: 1, shield: 14, applyVulnerable: 2, revealHint: true }, upEffect: { gainEnergy: 2, shield: 20, applyVulnerable: 3, revealHint: true, bonusDmg: 12 }
    },
    acoustic_shatter: {
      id: 'acoustic_shatter', name: '震音碎甲', en: 'Resonance Break', cost: 1, type: 'attack', rarity: 'rare', skillTag: '破盾', art: 'sonic',
      desc: '立即发出 12 点直击音波，震碎敌人全部护盾！',
      upName: '震音碎甲+', upDesc: '立即发出 18 点直击音波，震碎敌人全部护盾并施加 1 回合【破绽】！',
      effect: { directDmg: 12, stripEnemyShield: true }, upEffect: { directDmg: 18, stripEnemyShield: true, applyVulnerable: 1 }
    },
    synonym_storm: {
      id: 'synonym_storm', name: '万象剑雨', en: 'Myriad Sword Rain', cost: 2, type: 'attack', rarity: 'legendary', skillTag: '天阶', art: 'storm',
      desc: '天阶剑阵：答对造成 +32 伤害，若敌方有【破绽】再追加 +14 剑气！',
      upName: '万象剑雨+', upDesc: '天阶剑阵：答对造成 +42 伤害，敌方【破绽】再追加 +20 并摸 1 牌！',
      effect: { bonusDmg: 32, bonusIfVuln: 14 }, upEffect: { bonusDmg: 42, bonusIfVuln: 20, draw: 1 }
    }
  };

  /* ==================== 3 Cultivation Sects (三大修仙宗门) ==================== */
  const ARCHETYPES = [
    {
      id: 'hunter', name: '听风剑宗', subtitle: '闻道辨音 · 盲听剑流',
      focus: '专精听力 Part 1–4 拼写与转折拦截，自带回音慢诀与破釜问道',
      hp: 62, gold: 95, listeningBonus: 4, readingBonus: 0,
      startRelic: 'but_bell', startPotions: ['slow_tape', 'shield_flask'],
      starterDeck: ['strike_focus', 'strike_focus', 'grammar_wall', 'grammar_wall', 'echo_rewind', 'echo_rewind', 'blind_gambit', 'acoustic_shatter', 'quick_notes']
    },
    {
      id: 'arbiter', name: '玉简书院', subtitle: '明镜举证 · 破盾儒修',
      focus: '专精阅读 T/F/NG 举证暴击与同义破盾，自带铁证天雷与破妄天眼',
      hp: 62, gold: 95, listeningBonus: 0, readingBonus: 4,
      startRelic: 'cambridge_folio', startPotions: ['evidence_lens', 'shield_flask'],
      starterDeck: ['strike_focus', 'strike_focus', 'grammar_wall', 'grammar_wall', 'keyword_scan', 'keyword_scan', 'paraphrase_pierce', 'evidence_verdict', 'quick_notes']
    },
    {
      id: 'recon', name: '太和丹宗', subtitle: '听读双修 · 护盾反震',
      focus: '气血充盈、进退自如，最适合 5.5 冲 6.5 稳步突破境界',
      hp: 68, gold: 105, listeningBonus: 2, readingBonus: 2,
      startRelic: 'iron_proofread', startPotions: ['slow_tape', 'evidence_lens', 'heal_brew'],
      starterDeck: ['strike_focus', 'strike_focus', 'grammar_wall', 'grammar_wall', 'counter_aegis', 'keyword_scan', 'echo_rewind', 'combo_surge', 'calm_tea']
    }
  ];

  /* ==================== 10 Immortal Treasures (本命法宝) ==================== */
  const RELICS = {
    but_bell: { id: 'but_bell', name: '破妄铜铃', cost: 120, rarity: '灵宝', desc: '听力干扰战播报至转折词时鸣铃警示，拦截成功额外 +6 剑气与 +5 修为。' },
    double_lens: { id: 'double_lens', name: '双纹灵镜', cost: 115, rarity: '法器', desc: '听写答案含双写字母时映出字形结构，拼写命中额外 +7 伤害。' },
    paraphrase_compass: { id: 'paraphrase_compass', name: '万象罗盘', cost: 130, rarity: '灵宝', desc: '同义破盾战开局自动击破第 1 层阵眼，并凝聚 +8 护体灵盾。' },
    cambridge_folio: { id: 'cambridge_folio', name: '剑雅玉简', cost: 125, rarity: '灵宝', desc: '阅读 T/F/NG 命中原文证据句时，天雷暴击额外 +10 伤害并 +5 修为。' },
    iron_proofread: { id: 'iron_proofread', name: '玄玉护心镜', cost: 110, rarity: '法器', desc: '每场斗法开局自动凝聚 +12 点护体灵盾。' },
    nemesis_bounty: { id: 'nemesis_bounty', name: '斩魔悬赏符', cost: 120, rarity: '奇珍', desc: '斩灭心魔录中的旧错题时回复 10 气血、额外获得 +25 灵石与 +12 修为。' },
    steady_watch: { id: 'steady_watch', name: '定心青玉佩', cost: 135, rarity: '灵宝', desc: '每场斗法首次受伤减半；连击 ≥ 2 时每次答对自动获 +5 护盾。' },
    cassette_looper: { id: 'cassette_looper', name: '留音明珠', cost: 105, rarity: '法器', desc: '每场斗法前 2 次慢速重听不损暴击判定并凝聚 +4 护盾。' },
    combo_metronome: { id: 'combo_metronome', name: '连霄玉磬', cost: 145, rarity: '仙宝', desc: '每累计 3 连击，自动激射一道 16 点穿透剑芒！' },
    brass_battery: { id: 'brass_battery', name: '聚灵青瓷瓶', cost: 165, rarity: '仙宝', desc: '每回合灵力上限 +1（每回合 4 灵力），肆意连发高阶仙法！' }
  };

  /* ==================== 4 Immortal Elixirs (仙丹灵药) ==================== */
  const POTIONS = {
    slow_tape: { id: 'slow_tape', name: '缓音灵露', cost: 40, desc: '0.78× 慢放灵音并揭示本句关键词线索（不耗灵力）。' },
    evidence_lens: { id: 'evidence_lens', name: '破妄天眼丹', cost: 45, desc: '标亮阅读证据句 / 破除 1 层同义阵眼 / 排除 1 个干扰项。' },
    shield_flask: { id: 'shield_flask', name: '玄甲护体丹', cost: 35, desc: '立即凝聚 +18 点护体灵盾，稳挡心魔蓄力一击。' },
    heal_brew: { id: 'heal_brew', name: '青莲回春丹', cost: 40, desc: '立即调息恢复 20 点气血。' }
  };

  /* ==================== IELTS Listening & Reading Question Banks ==================== */
  const DICTATION_BANK = [
    { id: 'dic_01', part: 'Part 1', topic: '租房咨询', band: 6.0, sentenceBefore: 'The university office can help international students arrange temporary ', sentenceAfter: ' near the north gate.', wordLimit: 'ONE WORD ONLY', spoken: 'If you arrive before term starts, our welfare office can help you arrange temporary accommodation near the north gate. That is spelt A-C-C-O-M-M-O-D-A-T-I-O-N.', answers: ['accommodation'], displayAnswer: 'accommodation', trapType: '双写字母', hint: '双 c 双 m，以 -tion 结尾（不可数名词，勿加 s）', explanation: '雅思 Part 1 头号拼写心魔：double c + double m，且不可数。', paraphrase: { stem: 'arrange housing', match: 'arrange temporary accommodation' } },
    { id: 'dic_02', part: 'Part 1', topic: '课程报名', band: 6.0, sentenceBefore: 'Before the first workshop, participants are asked to fill in a short ', sentenceAfter: ' online.', wordLimit: 'ONE WORD ONLY', spoken: 'Before you attend the first workshop, could you please complete a short questionnaire on our website so the tutor knows your background?', answers: ['questionnaire'], displayAnswer: 'questionnaire', trapType: '双写字母', hint: 'question + 双 n + aire', explanation: '高频词 questionnaire 常漏写双 n 或末尾 e；fill in = complete。', paraphrase: { stem: 'fill in', match: 'complete' } },
    { id: 'dic_03', part: 'Part 1', topic: '运动中心', band: 5.5, sentenceBefore: 'The adult swimming lessons are now held every ', sentenceAfter: ' evening at 7:15.', wordLimit: 'ONE WORD ONLY', spoken: 'We used to run the adult swimming sessions on Tuesday nights, but because of pool maintenance they have been moved to Wednesday evenings at seven fifteen.', answers: ['wednesday'], displayAnswer: 'Wednesday', trapType: '转折+星期拼写', hint: '先提 Tuesday 后改口，Wed-nes-day 别漏中间的 d', explanation: 'used to 引出旧时间干扰项 Tuesday，真答案 Wednesday。', paraphrase: { stem: 'are now held', match: 'have been moved to' } },
    { id: 'dic_04', part: 'Part 1', topic: '社区活动', band: 6.0, sentenceBefore: 'The volunteer festival will officially open on ', sentenceAfter: '.', wordLimit: 'ONE WORD AND/OR A NUMBER', spoken: 'Originally we planned to open the volunteer festival on the twelfth of October, though the council approved the park permit for the fourteenth of October instead.', answers: ['14th october', '14 october', 'october 14', 'october 14th'], displayAnswer: '14 October', trapType: '数字日期干扰', hint: '排除 Originally 的 12th，捕捉 instead 后的 14th', explanation: 'Originally 为干扰计划，though... instead 切到最终日期 14 October。', paraphrase: { stem: 'officially open', match: 'approved the park permit for' } },
    { id: 'dic_05', part: 'Part 1', topic: '校园设施', band: 6.0, sentenceBefore: 'Gold members receive unlimited access to the gym and sauna ', sentenceAfter: '.', wordLimit: 'ONE WORD ONLY', spoken: 'With the standard card you only get the pool, whereas gold members can use all of our gym and sauna facilities without paying extra.', answers: ['facilities'], displayAnswer: 'facilities', trapType: '单复数 -ies', hint: 'facility 复数变 y 为 i 加 es', explanation: 'all of our 提示复数，facilities 漏 -ies 直接扣分。', paraphrase: { stem: 'unlimited access', match: 'use all of our ... without paying extra' } },
    { id: 'dic_06', part: 'Part 4', topic: '城市规划', band: 6.5, sentenceBefore: 'Many young families relocated to the outer ', sentenceAfter: ' after the new rail link opened.', wordLimit: 'ONE WORD ONLY', spoken: 'Once the express rail line connected the city centre to outlying districts, thousands of young families chose to move out to the suburbs for larger homes.', answers: ['suburbs'], displayAnswer: 'suburbs', trapType: '单复数 -s', hint: '郊区常用复数 suburbs，别漏末尾 s', explanation: 'the suburbs 惯用复数；relocated to = move out to。', paraphrase: { stem: 'relocated to', match: 'move out to' } },
    { id: 'dic_07', part: 'Part 1', topic: '餐饮预订', band: 6.0, sentenceBefore: 'Two guests in the booking require a ', sentenceAfter: ' menu.', wordLimit: 'ONE WORD ONLY', spoken: 'Let me check the dietary notes. None of your group have nut allergies, right? Oh, and you mentioned two guests need a vegetarian menu.', answers: ['vegetarian'], displayAnswer: 'vegetarian', trapType: '高频拼写', hint: 'vege-tarian，中间是 e 不是 i', explanation: 'vegetarian 极易错拼成 vegitarian。', paraphrase: { stem: 'require', match: 'need' } },
    { id: 'dic_08', part: 'Part 4', topic: '环境农业', band: 6.5, sentenceBefore: 'Excessive use of chemical ', sentenceAfter: ' can contaminate nearby rivers.', wordLimit: 'ONE WORD ONLY', spoken: 'When heavy rain washes across intensively farmed land, chemical fertilisers run off into nearby streams and gradually pollute the water supply.', answers: ['fertilisers', 'fertilizers'], displayAnswer: 'fertilisers', trapType: '复数+英美拼写', hint: '复数 -s，英式 fertilisers / 美式 fertilizers 皆可', explanation: '无冠词且音频读出复数 -s；contaminate = pollute。', paraphrase: { stem: 'contaminate', match: 'pollute' } },
    { id: 'dic_09', part: 'Part 1', topic: '门票费用', band: 5.5, sentenceBefore: 'The discounted student weekend pass costs £', sentenceAfter: '.', wordLimit: 'A NUMBER', spoken: 'A full adult weekend ticket is forty-eight pounds, but with a valid student card the discounted pass comes down to thirty-five pounds fifty.', answers: ['35.50', '35.5'], displayAnswer: '35.50', trapType: '价格干扰项', hint: '排除全价 48，捕捉 thirty-five fifty', explanation: '先报成人全价 48 干扰，but 后引出学生价 35.50。', paraphrase: { stem: 'discounted ... costs', match: 'comes down to' } },
    { id: 'dic_10', part: 'Part 4', topic: '建筑维护', band: 6.5, sentenceBefore: 'Historic timber bridges require regular ', sentenceAfter: ' to prevent structural decay.', wordLimit: 'ONE WORD ONLY', spoken: 'Unlike concrete structures, historic wooden bridges cannot be neglected; they demand routine maintenance every spring to stop the timber from rotting.', answers: ['maintenance'], displayAnswer: 'maintenance', trapType: '高频易错拼写', hint: 'main-ten-ance（不是 maintainance）', explanation: 'maintain 变名词中间改为 ten；regular = routine。', paraphrase: { stem: 'regular', match: 'routine' } },
    { id: 'dic_11', part: 'Part 1', topic: '博物馆展览', band: 6.0, sentenceBefore: 'A special photography ', sentenceAfter: ' opens in the West Gallery next month.', wordLimit: 'ONE WORD ONLY', spoken: 'We are also launching a temporary photography exhibition in the West Gallery next month, featuring polar landscapes from the nineteen twenties.', answers: ['exhibition'], displayAnswer: 'exhibition', trapType: '不发音字母 h', hint: 'ex-hi-bi-tion，别漏不发音的 h', explanation: 'exhibition 中 h 不发音，极易漏写。', paraphrase: { stem: 'opens', match: 'launching' } },
    { id: 'dic_12', part: 'Part 4', topic: '交通研究', band: 6.5, sentenceBefore: 'Real-time timetable screens significantly reduced anxiety among daily ', sentenceAfter: '.', wordLimit: 'ONE WORD ONLY', spoken: 'Installing live arrival boards on platforms did not make trains faster, yet surveys showed it sharply lowered stress levels among daily passengers.', answers: ['passengers'], displayAnswer: 'passengers', trapType: '双写 s + 复数', hint: 'pass-en-gers，among 后必接复数', explanation: 'among 后必接复数 passengers；anxiety = stress levels。', paraphrase: { stem: 'significantly reduced anxiety', match: 'sharply lowered stress levels' } },
    { id: 'dic_13', part: 'Part 4', topic: '学术组织', band: 6.5, sentenceBefore: 'All research proposals must be reviewed by an ethics ', sentenceAfter: ' before funding is released.', wordLimit: 'ONE WORD ONLY', spoken: 'Before any grant money is approved, every proposal involving human interviews has to be examined by the university ethics committee.', answers: ['committee'], displayAnswer: 'committee', trapType: '三组双写字母', hint: '双 m、双 t、双 e：com-mit-tee', explanation: '三双写经典词 committee；reviewed by = examined by。', paraphrase: { stem: 'reviewed by', match: 'examined by' } },
    { id: 'dic_14', part: 'Part 4', topic: '数据科学', band: 6.5, sentenceBefore: 'Early census takers struggled to compile reliable ', sentenceAfter: ' for rural regions.', wordLimit: 'ONE WORD ONLY', spoken: 'In the nineteenth century, poor road networks made it extraordinarily hard for officials to gather accurate statistics from remote countryside villages.', answers: ['statistics'], displayAnswer: 'statistics', trapType: '学术复数词', hint: 'sta-tis-tics，别漏末尾 s', explanation: 'compile reliable = gather accurate，注意 statistics 拼写。', paraphrase: { stem: 'compile reliable', match: 'gather accurate' } },
    { id: 'dic_15', part: 'Part 4', topic: '就业调查', band: 6.5, sentenceBefore: 'Over seventy percent of engineering ', sentenceAfter: ' secured employment within six months.', wordLimit: 'ONE WORD ONLY', spoken: 'According to the latest national report, more than seventy percent of engineering graduates found paid work within half a year of leaving university.', answers: ['graduates'], displayAnswer: 'graduates', trapType: '单复数 -s', hint: '毕业生复数 graduates', explanation: 'percent of 后接可数名词复数；secured employment = found paid work。', paraphrase: { stem: 'secured employment', match: 'found paid work' } },
    { id: 'dic_16', part: 'Part 4', topic: '环境生态', band: 6.0, sentenceBefore: 'Noise pollution can disrupt the breeding ', sentenceAfter: ' of coastal birds.', wordLimit: 'ONE WORD ONLY', spoken: 'Low-frequency engine noise from cargo ships does not always drive seabirds away, but it interferes with the natural breeding environment along the shoreline.', answers: ['environment'], displayAnswer: 'environment', trapType: '易漏字母 n', hint: 'en-vi-ron-ment，别漏中间的 n', explanation: 'environment 中间 n 轻读易漏；disrupt = interferes with。', paraphrase: { stem: 'disrupt', match: 'interferes with' } }
  ];

  const DISTRACTOR_BANK = [
    { id: 'dis_01', part: 'Part 3', topic: '学术课题讨论', band: 6.5, question: 'Which research method do the students finally decide to use for their transport project?', lines: [{ speaker: 'Maya', text: 'I was thinking we could hand out paper questionnaires outside the train station during rush hour.', isTurnSignal: false }, { speaker: 'Liam', text: 'People rushing for trains rarely stop to write answers. What about analysing city council traffic cameras instead?', isTurnSignal: false }, { speaker: 'Maya', text: 'Actually, I checked yesterday and getting permission for camera footage takes six weeks. On second thought, running brief audio interviews with cyclists at campus racks is far more realistic.', isTurnSignal: true }], options: ['Handing out paper questionnaires at the station', 'Analysing city council traffic camera footage', 'Conducting short interviews with campus cyclists', 'Reviewing historical railway timetables'], correctIndex: 2, turnSignalWord: 'Actually / On second thought', trapExplanation: '前两项都被逐一否决，Actually + On second thought 引出最终决定。', paraphrase: { stem: 'conducting short interviews', match: 'running brief audio interviews' } },
    { id: 'dis_02', part: 'Part 2', topic: '博物馆导览', band: 6.0, question: 'What is the main reason the Victorian Textile Room is closed this week?', lines: [{ speaker: 'Guide', text: 'Several visitors asked whether the Victorian Textile Room is shut because of the roof leak we had in March.', isTurnSignal: false }, { speaker: 'Guide', text: 'Fortunately, the roof repairs finished ahead of schedule and our new display cabinets have already arrived.', isTurnSignal: false }, { speaker: 'Guide', text: 'However, conservation staff are currently installing specialist humidity sensors to protect the delicate silk garments, so it will reopen next Monday.', isTurnSignal: true }], options: ['Ongoing roof repair work after a water leak', 'Delayed delivery of new display cabinets', 'Installation of climate-control monitoring equipment', 'A temporary shortage of gallery security staff'], correctIndex: 2, turnSignalWord: 'However', trapExplanation: '漏水和展柜先被排除，However 后给出真正原因 humidity sensors = climate-control monitoring equipment。', paraphrase: { stem: 'climate-control monitoring equipment', match: 'specialist humidity sensors' } },
    { id: 'dis_03', part: 'Part 3', topic: '论文反馈', band: 6.5, question: 'What does Dr. Patel recommend Ben change first in his literature review?', lines: [{ speaker: 'Ben', text: 'I know my bibliography is a bit messy, so I was planning to reformat all the citations tonight.', isTurnSignal: false }, { speaker: 'Dr. Patel', text: 'Leave the formatting until the final draft, Ben, and your opening historical background is actually quite solid.', isTurnSignal: false }, { speaker: 'Dr. Patel', text: 'Rather than polishing references now, you urgently need to group the recent studies by theme instead of listing them year by year.', isTurnSignal: true }], options: ['Fix the citation formatting in the bibliography', 'Expand the opening historical background section', 'Reorganise recent sources according to key topics', 'Replace older journal articles with newer textbooks'], correctIndex: 2, turnSignalWord: 'Rather than', trapExplanation: '格式被叫停，历史背景获肯定，Rather than 引出真正建议：group by theme = reorganise according to key topics。', paraphrase: { stem: 'reorganise according to key topics', match: 'group the recent studies by theme' } },
    { id: 'dis_04', part: 'Part 2', topic: '自然保护区', band: 6.0, question: 'Where should volunteers meet for Saturday morning bird-watching?', lines: [{ speaker: 'Ranger', text: 'Normally our weekend bird-watching walks start outside the Lakeside Cafe, so regular members might head straight there.', isTurnSignal: false }, { speaker: 'Ranger', text: 'The main car park gate is also being repainted early on Saturday.', isTurnSignal: false }, { speaker: 'Ranger', text: 'Instead, please gather beside the wooden footbridge at seven thirty so we do not disturb the nesting swans near the cafe.', isTurnSignal: true }], options: ['Outside the Lakeside Cafe', 'At the main car park entrance gate', 'Next to the wooden footbridge', 'Inside the reserve visitor reception'], correctIndex: 2, turnSignalWord: 'Normally ... Instead', trapExplanation: 'Normally 报惯例干扰项，Instead 切到最终集合点 wooden footbridge。', paraphrase: { stem: 'next to', match: 'beside' } },
    { id: 'dis_05', part: 'Part 3', topic: '实验复盘', band: 6.5, question: 'What surprised both students most about the battery experiment results?', lines: [{ speaker: 'Chloe', text: 'I expected the low-temperature chamber to drain the batteries rapidly, and sure enough capacity dropped by a third.', isTurnSignal: false }, { speaker: 'Noah', text: 'Right, that matched the textbook curve. And the charging speed was slow just like last semester.', isTurnSignal: false }, { speaker: 'Chloe', text: 'What caught us completely off guard, though, was how quickly the recycled cells recovered their voltage once warmed back up.', isTurnSignal: true }], options: ['The steep capacity loss in freezing temperatures', 'The slow overall charging speed of the cells', 'The rapid rebound of recycled cells after warming', 'The inaccuracy of the digital voltage sensors'], correctIndex: 2, turnSignalWord: 'though / caught us off guard', trapExplanation: '前两项均为意料之中，though 引出意外发现：recovered quickly = rapid rebound。', paraphrase: { stem: 'surprised ... most', match: 'caught us completely off guard' } },
    { id: 'dis_06', part: 'Part 2', topic: '城市单车计划', band: 6.0, question: 'What new feature will the city bike-share scheme introduce this autumn?', lines: [{ speaker: 'Coordinator', text: 'Many commuters requested lower monthly fees, and while we are freezing current prices, we cannot cut subscriptions yet.', isTurnSignal: false }, { speaker: 'Coordinator', text: 'We also trialled cargo trailers in summer, but maintenance costs proved too high.', isTurnSignal: false }, { speaker: 'Coordinator', text: 'What we are rolling out this autumn is a fleet of electric-assist bikes designed specifically for the steep hillside districts.', isTurnSignal: true }], options: ['Reduced monthly subscription prices', 'Detachable cargo trailers for shopping', 'Motor-assisted bicycles for hilly neighbourhoods', 'Twenty-four-hour repair vans on main roads'], correctIndex: 2, turnSignalWord: 'while / but / rolling out', trapExplanation: '降价和拖车均被排除，rolling out 引出新特性 electric-assist bikes。', paraphrase: { stem: 'hilly neighbourhoods', match: 'steep hillside districts' } },
    { id: 'dis_07', part: 'Part 3', topic: '戏剧社排练', band: 6.5, question: 'Why did the pair decide to shorten Act Two of their student play?', lines: [{ speaker: 'Zoe', text: 'At first I worried the lighting cues in Act Two were too complex for the technicians, but the crew handled them effortlessly.', isTurnSignal: false }, { speaker: 'Sam', text: 'And the theatre booking actually gives us an extra twenty minutes if we want it.', isTurnSignal: false }, { speaker: 'Zoe', text: 'Still, during rehearsal the courtroom dialogue dragged on so long that the tension vanished, so trimming three pages keeps the audience engaged.', isTurnSignal: true }], options: ['The lighting cues were too hard for technicians', 'The theatre venue shortened their booking time', 'A slow dialogue scene weakened dramatic pacing', 'Two lead actors could not memorise the script'], correctIndex: 2, turnSignalWord: 'At first ... Still', trapExplanation: '灯光和场地时间都是反向干扰项，Still 后指出真正原因：dragged on / tension vanished = weakened dramatic pacing。', paraphrase: { stem: 'weakened dramatic pacing', match: 'dragged on so long that the tension vanished' } },
    { id: 'dis_08', part: 'Part 2', topic: '社区图书馆', band: 6.0, question: 'Which service in the renovated library now requires advance online booking?', lines: [{ speaker: 'Librarian', text: 'You no longer need to reserve general study desks; just walk in and take any free seat on the first floor.', isTurnSignal: false }, { speaker: 'Librarian', text: 'The children storytelling corner is also open on a drop-in basis every afternoon.', isTurnSignal: false }, { speaker: 'Librarian', text: 'However, if you want to use our soundproof podcast recording booths, you must book a slot online at least a day ahead.', isTurnSignal: true }], options: ['First-floor quiet study desks', 'The afternoon children storytelling corner', 'The soundproof audio recording booths', 'Self-service colour printing stations'], correctIndex: 2, turnSignalWord: 'no longer ... However', trapExplanation: '前两项由 no longer / drop-in basis 排除，However 引出必预约项 podcast recording booths。', paraphrase: { stem: 'advance online booking', match: 'book a slot online at least a day ahead' } }
  ];

  const MAP_BANK = [
    { id: 'map_01', title: 'Westbrook Botanical Gardens', part: 'Part 2 · 地图题', band: 6.0, roads: [{ x1: 280, y1: 295, x2: 280, y2: 60 }, { x1: 75, y1: 185, x2: 485, y2: 185 }, { x1: 75, y1: 88, x2: 485, y2: 88 }], landmarks: [{ label: 'Main Gate', x: 280, y: 292, w: 96, h: 26, kind: 'entrance' }, { label: 'Fountain', x: 280, y: 185, w: 78, h: 28, kind: 'hub' }, { label: 'Glasshouse', x: 430, y: 245, w: 96, h: 30, kind: 'building' }, { label: 'Pond', x: 130, y: 245, w: 76, h: 30, kind: 'water' }], pins: [{ id: 'A', x: 120, y: 135 }, { id: 'B', x: 195, y: 55 }, { id: 'C', x: 375, y: 55 }, { id: 'D', x: 445, y: 135 }, { id: 'E', x: 195, y: 238 }, { id: 'F', x: 365, y: 238 }], missions: [{ target: 'Seed Bank Exhibition', spoken: 'Walk straight north from the Main Gate until you reach the central Fountain. Ignore the first path to the east; instead, keep heading north all the way past the upper crossroad and turn immediately right; the Seed Bank Exhibition is on the north side of that lane.', correctPin: 'C', keywords: 'straight north → past upper crossroad → turn right → north side', explanation: '从南侧 Main Gate 一路向北越过 Fountain 和上方路口，右转（向东），上方道路北侧即 C。' }, { target: 'Herb Café', spoken: 'To find the Herb Café, head north from the Main Gate, turn left at the Fountain, and you will see it on the north side of the path, directly across from the Pond.', correctPin: 'A', keywords: 'turn left at Fountain → north side → across from Pond', explanation: '在 Fountain 处左转向西，路北侧正对 Pond 的点位即 A。' }] },
    { id: 'map_02', title: 'Harbourside Science Campus', part: 'Part 2 · 地图题', band: 6.5, roads: [{ x1: 75, y1: 165, x2: 490, y2: 165 }, { x1: 210, y1: 50, x2: 210, y2: 285 }, { x1: 380, y1: 50, x2: 380, y2: 285 }], landmarks: [{ label: 'West Gate', x: 64, y: 165, w: 82, h: 28, kind: 'entrance' }, { label: 'Library', x: 295, y: 112, w: 84, h: 30, kind: 'building' }, { label: 'Lecture Hall', x: 295, y: 222, w: 98, h: 30, kind: 'building' }, { label: 'Harbour', x: 492, y: 165, w: 72, h: 120, kind: 'water' }], pins: [{ id: 'A', x: 140, y: 110 }, { id: 'B', x: 140, y: 225 }, { id: 'C', x: 295, y: 52 }, { id: 'D', x: 425, y: 95 }, { id: 'E', x: 425, y: 235 }, { id: 'F', x: 295, y: 278 }], missions: [{ target: 'Robotics Lab', spoken: 'Enter through the West Gate and follow the main avenue east. Do not turn near the Library; keep going east past the second junction and turn south towards the water; the Robotics Lab sits on the southeast corner facing the Harbour.', correctPin: 'E', keywords: 'east from West Gate → past 2nd junction → turn south → facing Harbour', explanation: '从 West Gate 向东过两个十字路口后向南拐，靠东南角面向 Harbour 的是 E。' }, { target: 'Student Advice Centre', spoken: 'For the Student Advice Centre, walk in from the West Gate and take the very first turning on your left; it is located immediately on the western side before you reach the north boundary.', correctPin: 'A', keywords: 'from West Gate → first turning left (north) → western side', explanation: '由 West Gate 向东，第一个路口左转向北、西侧紧邻的便是 A。' }] },
    { id: 'map_03', title: 'Oakridge Community Sports Park', part: 'Part 2 · 地图题', band: 6.0, roads: [{ x1: 280, y1: 295, x2: 280, y2: 52 }, { x1: 95, y1: 155, x2: 465, y2: 155 }], landmarks: [{ label: 'South Entry', x: 280, y: 292, w: 98, h: 26, kind: 'entrance' }, { label: 'Main Stadium', x: 280, y: 155, w: 108, h: 32, kind: 'hub' }, { label: 'Car Park', x: 130, y: 245, w: 86, h: 30, kind: 'building' }, { label: 'Running Track', x: 430, y: 82, w: 108, h: 30, kind: 'building' }], pins: [{ id: 'A', x: 135, y: 85 }, { id: 'B', x: 225, y: 85 }, { id: 'C', x: 355, y: 225 }, { id: 'D', x: 440, y: 225 }, { id: 'E', x: 135, y: 190 }, { id: 'F', x: 345, y: 60 }], missions: [{ target: 'Indoor Climbing Wall', spoken: 'From the South Entry, walk up towards the Main Stadium, then turn right onto the east avenue. Rather than stopping next to the stadium, continue to the far eastern end on the south side of the road to reach the Indoor Climbing Wall.', correctPin: 'D', keywords: 'north to Stadium → turn right (east) → far eastern end, south side', explanation: '在体育场右转向东，排除紧邻体育场的 C，走到东端南侧即 D。' }, { target: 'Cycle Hire Shed', spoken: 'If you need a bicycle, head up from South Entry, turn left at the Main Stadium, and you will find the Cycle Hire Shed tucked on the south side of that west lane, just north of the Car Park.', correctPin: 'E', keywords: 'turn left (west) → south side → just north of Car Park', explanation: '在体育场左转向西，西路南侧、刚好在 Car Park 正北方的即 E。' }] },
    { id: 'map_04', title: 'Hinchingbrooke Country Park', part: 'Part 2 · 地图题（剑19风）', sourceTag: '剑19 生态公园', bookNum: 19, isLatest: true, band: 6.5, roads: [{ x1: 90, y1: 270, x2: 470, y2: 270 }, { x1: 280, y1: 295, x2: 280, y2: 56 }, { x1: 120, y1: 125, x2: 455, y2: 125 }], landmarks: [{ label: 'Park Entrance', x: 280, y: 296, w: 112, h: 24, kind: 'entrance' }, { label: 'Main Lake', x: 155, y: 195, w: 114, h: 52, kind: 'water' }, { label: 'Visitor Centre', x: 385, y: 220, w: 108, h: 28, kind: 'hub' }, { label: 'Wetland Marsh', x: 410, y: 74, w: 110, h: 30, kind: 'water' }], pins: [{ id: 'A', x: 130, y: 76 }, { id: 'B', x: 225, y: 76 }, { id: 'C', x: 340, y: 165 }, { id: 'D', x: 445, y: 165 }, { id: 'E', x: 120, y: 244 }, { id: 'F', x: 325, y: 76 }], missions: [{ target: 'Bird-Watching Hide', spoken: 'From the Park Entrance, walk straight north along the central trail past the Main Lake. At the upper woodland path, turn right toward the Wetland Marsh; the Bird-Watching Hide is on the north side, just before you reach the marsh edge.', correctPin: 'F', keywords: 'straight north → upper path turn right → north side, just before Wetland Marsh', explanation: '从入口向北至上方林道右转（向东），在北侧紧邻 Wetland Marsh 西边入口前的点位是 F。' }, { target: 'Woodland Adventure Playground', spoken: 'For families looking for the Adventure Playground, go north past the lake and turn left at the upper junction. Ignore the first clearing right beside the junction; keep heading west to the far northwest corner.', correctPin: 'A', keywords: 'upper junction turn left (west) → ignore first clearing → far northwest corner', explanation: '上方路口左转向西，排除紧挨路口的 B，最西北角即 A。' }] },
    { id: 'map_05', title: 'Maritime Heritage Museum', part: 'Part 2 · 地图题（剑20风）', sourceTag: '剑20 海事馆', bookNum: 20, isLatest: true, band: 6.5, roads: [{ x1: 70, y1: 175, x2: 485, y2: 175 }, { x1: 185, y1: 54, x2: 185, y2: 290 }, { x1: 355, y1: 54, x2: 355, y2: 290 }], landmarks: [{ label: 'Ticket Foyer', x: 64, y: 175, w: 86, h: 30, kind: 'entrance' }, { label: 'Dry Dock', x: 270, y: 240, w: 102, h: 40, kind: 'water' }, { label: 'Atrium', x: 270, y: 118, w: 86, h: 28, kind: 'hub' }, { label: 'Quayside Pier', x: 486, y: 175, w: 82, h: 108, kind: 'water' }], pins: [{ id: 'A', x: 125, y: 98 }, { id: 'B', x: 125, y: 245 }, { id: 'C', x: 270, y: 60 }, { id: 'D', x: 410, y: 102 }, { id: 'E', x: 410, y: 242 }, { id: 'F', x: 225, y: 148 }], missions: [{ target: 'Shipwreck Cinema', spoken: 'Starting from the Ticket Foyer, walk east down the main corridor past the first crossing and the Atrium. Continue straight until the second corridor, then turn north; the Shipwreck Cinema sits in the northeast gallery overlooking the pier.', correctPin: 'D', keywords: 'east past Atrium → second corridor turn north → northeast gallery overlooking Pier', explanation: '向东经过 Atrium 后在第二个走廊向北转，东北角面向 Quayside Pier 的点位为 D。' }, { target: 'Model Boat Workshop', spoken: 'To reach the Model Boat Workshop, leave the Ticket Foyer heading east, take the very first turn south, and look immediately to your right on the western side before reaching the southern wall.', correctPin: 'B', keywords: 'east from Foyer → first turn south → immediately on your right (west side)', explanation: '从 Ticket Foyer 向东在第一条纵道向南拐，面向南行时的右手边即西侧 B。' }] },
    { id: 'map_06', title: 'Hillside Organic Eco-Farm', part: 'Part 2 · 地图题（剑21风）', sourceTag: '剑21 生态农场', bookNum: 21, isLatest: true, band: 7.0, roads: [{ x1: 280, y1: 295, x2: 280, y2: 52 }, { x1: 85, y1: 210, x2: 475, y2: 210 }, { x1: 115, y1: 105, x2: 445, y2: 105 }], landmarks: [{ label: 'Farm Gate', x: 280, y: 296, w: 94, h: 24, kind: 'entrance' }, { label: 'Duck Stream', x: 430, y: 258, w: 96, h: 28, kind: 'water' }, { label: 'Old Windmill', x: 280, y: 105, w: 96, h: 28, kind: 'hub' }, { label: 'Apple Orchard', x: 130, y: 158, w: 102, h: 32, kind: 'building' }], pins: [{ id: 'A', x: 120, y: 64 }, { id: 'B', x: 205, y: 64 }, { id: 'C', x: 375, y: 64 }, { id: 'D', x: 425, y: 155 }, { id: 'E', x: 145, y: 256 }, { id: 'F', x: 345, y: 155 }], missions: [{ target: 'Artisan Cheese Dairy', spoken: 'Walk north from the Farm Gate, cross the lower lane, and keep going until you reach the Old Windmill. Rather than turning west toward the orchard, take the upper track east; the Artisan Cheese Dairy is on the north side of that upper track.', correctPin: 'C', keywords: 'north to Old Windmill → rather than west, go east on upper track → north side', explanation: '向北到 Old Windmill 处排除向西干扰，改走上方东路，路北侧即 C。' }, { target: 'Farmhouse Bakery', spoken: 'Before you even reach the orchard, turn left at the very first lane after entering the Farm Gate; the Farmhouse Bakery is on the south side of that lower lane, opposite the Apple Orchard.', correctPin: 'E', keywords: 'first lane turn left (west) → south side of lower lane, opposite Orchard', explanation: '进门第一条横道即左转向西，南侧正对 Apple Orchard 的位置是 E。' }] }
  ];

  const TFNG_BANK = [
    { id: 'tfng_01', topic: '海洋生态', title: 'Urban Oyster Reefs and Coastal Resilience', band: 6.5, sentences: [{ idx: 1, text: 'In the nineteenth century, dense oyster beds lined New York Harbor and filtered millions of litres of seawater every day.' }, { idx: 2, text: 'Decades of industrial dredging and sewage discharge wiped out nearly all of those natural reefs by the early 1900s.' }, { idx: 3, text: 'Since 2014, a coalition of marine biologists and local schools has restored over one hundred million oysters using recycled restaurant shells.' }, { idx: 4, text: 'Unlike rigid concrete seawalls, living oyster reefs grow upward over time and absorb up to half of incoming wave energy during moderate storms.' }, { idx: 5, text: 'However, city authorities still forbid commercial harvesting in the harbour because trace pollutants persist in the seabed sediment.' }], claims: [{ id: 'tfng_01_c1', statement: 'By the start of the twentieth century, human activity had destroyed almost the entire native oyster population in New York Harbor.', verdict: 'TRUE', evidenceIdx: 2, stemTerm: 'destroyed almost the entire native oyster population', passageTerm: 'wiped out nearly all of those natural reefs by the early 1900s', explanation: '句 2 精准对应时间与结果：early 1900s = start of 20th century，wiped out nearly all = destroyed almost the entire。' }, { id: 'tfng_01_c2', statement: 'Living oyster reefs are less expensive to maintain than traditional concrete seawalls.', verdict: 'NOT GIVEN', evidenceIdx: null, stemTerm: 'less expensive to maintain', passageTerm: '未提及维护成本比较', explanation: '句 4 只比较了防浪特性，从未比较维护费用 → NOT GIVEN。' }, { id: 'tfng_01_c3', statement: 'Local restaurants are currently allowed to harvest and serve oysters collected from the restored harbour reefs.', verdict: 'FALSE', evidenceIdx: 5, stemTerm: 'currently allowed to harvest', passageTerm: 'city authorities still forbid commercial harvesting', explanation: '句 5 明确禁止商业捕捞（still forbid），与 allowed 矛盾 → FALSE。' }] },
    { id: 'tfng_02', topic: '古代科技史', title: 'The Antikythera Mechanism', band: 6.5, sentences: [{ idx: 1, text: 'Recovered from a Greek shipwreck in 1901, the Antikythera Mechanism was initially dismissed as a corroded lump of bronze.' }, { idx: 2, text: 'High-resolution X-ray scans in the 2000s revealed more than thirty interlocking gearwheels engineered to track solar and lunar eclipses.' }, { idx: 3, text: 'Scholars now agree that the device also predicted the four-year cycle of the ancient Olympic Games.' }, { idx: 4, text: 'Although its intricate craftsmanship suggests an established workshop tradition, no comparable geared instrument from that era has survived.' }, { idx: 5, text: 'Historians continue to debate whether the mechanism was commissioned by a wealthy patron or built primarily for public instruction.' }], claims: [{ id: 'tfng_02_c1', statement: 'Archaeologists immediately recognised the scientific significance of the bronze fragments upon discovery in 1901.', verdict: 'FALSE', evidenceIdx: 1, stemTerm: 'immediately recognised the scientific significance', passageTerm: 'was initially dismissed as a corroded lump of bronze', explanation: '句 1 表示起初被轻视为锈蚀铜块（initially dismissed），与立刻识别价值矛盾 → FALSE。' }, { id: 'tfng_02_c2', statement: 'Besides astronomical events, the device kept track of a major recurring sporting festival.', verdict: 'TRUE', evidenceIdx: 3, stemTerm: 'major recurring sporting festival', passageTerm: 'four-year cycle of the ancient Olympic Games', explanation: '句 3 说明装置还能预测四年一届的古奥运会 → TRUE。' }, { id: 'tfng_02_c3', statement: 'Most researchers believe the mechanism was built on the island of Rhodes.', verdict: 'NOT GIVEN', evidenceIdx: null, stemTerm: 'built on the island of Rhodes', passageTerm: '未提及产地 Rhodes', explanation: '全文未提及具体产地 Rhodes → NOT GIVEN。' }] },
    { id: 'tfng_03', topic: '心理与睡眠', title: 'Biphasic Sleep Before Artificial Lighting', band: 6.5, sentences: [{ idx: 1, text: 'Historian Roger Ekirch examined hundreds of pre-industrial diaries and court records across Europe and noticed repeated references to a "first sleep" and a "second sleep".' }, { idx: 2, text: 'Before widespread street lighting, many adults slept for roughly four hours after dusk, woke for an hour of quiet conversation or reading, and then returned to bed until dawn.' }, { idx: 3, text: 'Controlled laboratory studies in the 1990s found that when volunteers were deprived of electric light for fourteen hours nightly, they naturally reverted to a similar two-segment rhythm.' }, { idx: 4, text: 'However, sleep scientists caution that biphasic sleep was not universal, as working hours and climate varied sharply between regions.' }, { idx: 5, text: 'Modern patients who wake briefly at 2 a.m. often suffer anxiety largely because they assume uninterrupted eight-hour sleep is the only healthy norm.' }], claims: [{ id: 'tfng_03_c1', statement: 'In 1990s lab trials, participants without evening artificial light spontaneously shifted toward a split sleep pattern.', verdict: 'TRUE', evidenceIdx: 3, stemTerm: 'spontaneously shifted toward a split sleep pattern', passageTerm: 'naturally reverted to a similar two-segment rhythm', explanation: '句 3 中 naturally reverted to = spontaneously shifted toward → TRUE。' }, { id: 'tfng_03_c2', statement: 'Sleep researchers confirm that virtually every pre-industrial society followed the two-stage sleep schedule.', verdict: 'FALSE', evidenceIdx: 4, stemTerm: 'virtually every pre-industrial society followed', passageTerm: 'caution that biphasic sleep was not universal', explanation: '句 4 明确提示并非普遍存在（not universal），与绝对词冲突 → FALSE。' }, { id: 'tfng_03_c3', statement: 'Ekirch’s research inspired several European hospitals to change their night-shift timetables.', verdict: 'NOT GIVEN', evidenceIdx: null, stemTerm: 'inspired European hospitals to change timetables', passageTerm: '未提及医院夜班改革', explanation: '全文未提及医院或夜班表 → NOT GIVEN。' }] },
    { id: 'tfng_04', topic: '建筑材料', title: 'Cross-Laminated Timber in High-Rise Construction', band: 6.5, sentences: [{ idx: 1, text: 'Cross-laminated timber (CLT) is manufactured by gluing layers of kiln-dried softwood boards at right angles to one another.' }, { idx: 2, text: 'This perpendicular layering gives the panels strength comparable to reinforced concrete while weighing roughly a fifth as much.' }, { idx: 3, text: 'Because panels are precision-cut in factories before reaching the building site, on-site assembly noise and construction waste drop dramatically.' }, { idx: 4, text: 'Contrary to popular fear, thick CLT beams do not ignite rapidly; their outer surface forms a protective char layer that insulates the structural core.' }, { idx: 5, text: 'Even so, strict insurance rules and uneven forestry certification continue to slow adoption in several Asian megacities.' }], claims: [{ id: 'tfng_04_c1', statement: 'CLT panels are significantly lighter than reinforced concrete of similar structural strength.', verdict: 'TRUE', evidenceIdx: 2, stemTerm: 'significantly lighter ... similar structural strength', passageTerm: 'strength comparable to reinforced concrete while weighing roughly a fifth as much', explanation: '句 2 说明强度相当但重量仅约五分之一 → TRUE。' }, { id: 'tfng_04_c2', statement: 'Thick CLT beams catch fire more quickly than conventional building materials because wood cannot resist heat.', verdict: 'FALSE', evidenceIdx: 4, stemTerm: 'catch fire more quickly', passageTerm: 'do not ignite rapidly; their outer surface forms a protective char layer', explanation: '句 4 明确反驳起火快的误解，炭化层会隔热保护核心 → FALSE。' }, { id: 'tfng_04_c3', statement: 'Scandinavian architects currently design more CLT towers than North American firms.', verdict: 'NOT GIVEN', evidenceIdx: null, stemTerm: 'Scandinavian architects ... more ... than North American', passageTerm: '未提及北欧与北美对比', explanation: '全文未比较北欧与北美设计数量 → NOT GIVEN。' }] },
    { id: 'tfng_05', topic: '农业与生物', title: 'Mycorrhizal Fungal Networks in Forests', band: 7.0, sentences: [{ idx: 1, text: 'Beneath most temperate forest floors lies a microscopic web of mycorrhizal fungi linked directly to tree roots.' }, { idx: 2, text: 'Trees supply these fungi with up to thirty percent of the sugars produced through photosynthesis, receiving soil phosphorus and nitrogen in return.' }, { idx: 3, text: 'Radioactive carbon tracing experiments proved that nutrients can move from shaded seedlings to established canopy trees, and vice versa.' }, { idx: 4, text: 'Popular media often portrays this exchange as altruistic cooperation, yet ecologists emphasise that fungi frequently hoard minerals to maximise their own growth.' }, { idx: 5, text: 'Clear-cutting entire woodland plots disrupts the underground filaments, making newly planted saplings far more vulnerable to drought.' }], claims: [{ id: 'tfng_05_c1', statement: 'Both trees and mycorrhizal fungi gain essential resources from their underground partnership.', verdict: 'TRUE', evidenceIdx: 2, stemTerm: 'Both ... gain essential resources', passageTerm: 'Trees supply ... sugars ... receiving soil phosphorus and nitrogen in return', explanation: '句 2 清楚说明双方互惠交换 → TRUE。' }, { id: 'tfng_05_c2', statement: 'Most ecologists agree with popular media that fungal networks operate purely for the selfless benefit of neighbouring trees.', verdict: 'FALSE', evidenceIdx: 4, stemTerm: 'agree ... operate purely for the selfless benefit', passageTerm: 'yet ecologists emphasise that fungi frequently hoard minerals to maximise their own growth', explanation: '句 4 用 yet 反驳纯粹利他论断 → FALSE。' }, { id: 'tfng_05_c3', statement: 'Tropical rainforests contain a higher diversity of mycorrhizal species than temperate forests.', verdict: 'NOT GIVEN', evidenceIdx: null, stemTerm: 'Tropical rainforests ... higher diversity', passageTerm: '未提及热带雨林对比', explanation: '全文仅提温带森林，未与热带雨林对比 → NOT GIVEN。' }] },
    { id: 'tfng_06', topic: '城市交通史', title: 'The Rise and Fall of Urban Streetcars', band: 6.0, sentences: [{ idx: 1, text: 'By 1915, electric streetcars carried more than ninety percent of urban commuters across major North American cities.' }, { idx: 2, text: 'Private streetcar companies were legally bound to fixed five-cent fares, which eroded profits sharply when inflation surged after World War I.' }, { idx: 3, text: 'At the same time, booming private car ownership congested shared streets and slowed tram schedules to a crawl.' }, { idx: 4, text: 'Although a famous 1949 court case revealed that tyre and bus manufacturers bought several struggling tramlines, historians note that ridership had already been declining for two decades.' }, { idx: 5, text: 'Today, over thirty cities have reintroduced modern light-rail corridors to curb downtown emissions.' }], claims: [{ id: 'tfng_06_c1', statement: 'Rising post-war inflation combined with capped ticket prices damaged the profitability of streetcar operators.', verdict: 'TRUE', evidenceIdx: 2, stemTerm: 'capped ticket prices damaged profitability', passageTerm: 'bound to fixed five-cent fares, which eroded profits sharply when inflation surged', explanation: '句 2 中 fixed five-cent fares = capped ticket prices，eroded profits = damaged profitability → TRUE。' }, { id: 'tfng_06_c2', statement: 'Streetcar passenger numbers remained steadily rising until bus manufacturers purchased the lines in 1949.', verdict: 'FALSE', evidenceIdx: 4, stemTerm: 'remained steadily rising until 1949', passageTerm: 'ridership had already been declining for two decades', explanation: '句 4 明确指出客流此前早已下滑二十年 → FALSE。' }, { id: 'tfng_06_c3', statement: 'Modern light-rail networks carry a larger share of commuters today than streetcars did in 1915.', verdict: 'NOT GIVEN', evidenceIdx: null, stemTerm: 'larger share of commuters today than in 1915', passageTerm: '未提供当代轻轨通勤占比', explanation: '句 5 未比较当代轻轨与 1915 年的占比 → NOT GIVEN。' }] }
  ];

  const SYNONYM_BANK = [
    { id: 'syn_01', topic: '高频动词替换', band: 6.0, pairs: [{ stem: 'reduce', match: 'cut down on', note: '削减、降低' }, { stem: 'cause / trigger', match: 'give rise to', note: '引发、导致' }, { stem: 'abandon', match: 'discontinue', note: '放弃、中止' }, { stem: 'resemble', match: 'bear a likeness to', note: '与……相似' }] },
    { id: 'syn_02', topic: '研究论证替换', band: 6.5, pairs: [{ stem: 'unforeseen obstacle', match: 'unexpected hurdle', note: '意外障碍' }, { stem: 'financial backing', match: 'monetary support', note: '资金支持' }, { stem: 'compile data', match: 'gather statistics', note: '汇总数据' }, { stem: 'doubt a claim', match: 'question an assertion', note: '质疑论断' }] },
    { id: 'syn_03', topic: '趋势变化替换', band: 6.0, pairs: [{ stem: 'rapid expansion', match: 'swift proliferation', note: '迅速扩张' }, { stem: 'scarce resources', match: 'materials in short supply', note: '稀缺资源' }, { stem: 'slightly decline', match: 'dip marginally', note: '小幅下降' }, { stem: 'remain stable', match: 'stay relatively constant', note: '保持平稳' }] },
    { id: 'syn_04', topic: '环境与城市规划', band: 6.5, pairs: [{ stem: 'contaminate water', match: 'pollute the water supply', note: '污染水源' }, { stem: 'relocate to suburbs', match: 'move to outlying districts', note: '迁往郊区' }, { stem: 'curb emissions', match: 'limit greenhouse output', note: '抑制排放' }, { stem: 'coastal erosion', match: 'wearing away of shorelines', note: '海岸侵蚀' }] },
    { id: 'syn_05', topic: '听力场景转述', band: 6.0, pairs: [{ stem: 'free of charge', match: 'without paying extra', note: '免费' }, { stem: 'book in advance', match: 'reserve a slot ahead', note: '提前预约' }, { stem: 'regular maintenance', match: 'routine upkeep', note: '定期维护' }, { stem: 'register for a course', match: 'sign up for classes', note: '报名课程' }] },
    { id: 'syn_06', topic: '学术高阶替换', band: 7.0, pairs: [{ stem: 'widespread adoption', match: 'broad uptake', note: '广泛采纳' }, { stem: 'vulnerable to drought', match: 'susceptible to dry spells', note: '易受干旱影响' }, { stem: 'outweigh the drawbacks', match: 'exceed the disadvantages', note: '利大于弊' }, { stem: 'prior to', match: 'preceding', note: '在……之前' }] }
  ];

  const HEADING_BANK = [
    { id: 'hd_01', topic: '段落主旨 · 能源史', band: 6.5, paragraph: 'When nineteenth-century engineers first harnessed river waterfalls to spin copper coils, electricity could barely travel three kilometres before heat losses drained the wires. Only after alternating-current transformers allowed voltage to be stepped up for cross-country lines and stepped down safely near homes did remote hydroelectric dams become commercially viable.', options: ['Early obstacles to long-distance power delivery and how they were overcome', 'Environmental consequences of damming mountain rivers for industry', 'Why residential consumers resisted paying for municipal electricity', 'A comparison of copper mining output in the nineteenth century'], correctIndex: 0, anchorQuote: 'could barely travel three kilometres ... Only after alternating-current transformers ... commercially viable', explanation: '全段结构为「早期远距离输电损耗瓶颈 → 交流变压器突破使远距离水电可行」，选 A。', paraphrase: { stem: 'obstacles to long-distance power delivery', match: 'could barely travel three kilometres before heat losses drained the wires' } },
    { id: 'hd_02', topic: '段落主旨 · 认知科学', band: 6.5, paragraph: 'Contrary to the belief that multitasking sharpens mental agility, brain-imaging trials reveal that humans do not process two complex tasks simultaneously. Instead, the prefrontal cortex rapidly toggles between rule sets, leaving a brief "switch cost" each time attention shifts—errors accumulate and completion times stretch by up to forty percent.', options: ['How age influences the speed of visual memory recall', 'Neurological evidence explaining why rapid task-switching lowers efficiency', 'Workplace training programmes that double employee productivity', 'Differences between spoken and written instructions in lab tests'], correctIndex: 1, anchorQuote: 'brain-imaging trials reveal ... rapidly toggles ... switch cost ... completion times stretch', explanation: '脑成像证据揭示任务切换代价导致出错与耗时增加 → 选 B。', paraphrase: { stem: 'lowers efficiency', match: 'errors accumulate and completion times stretch by up to forty percent' } },
    { id: 'hd_03', topic: '段落主旨 · 植物演化', band: 6.5, paragraph: 'Desert succulents have evolved waxy cuticles and shallow, spreading root mats to capture rare cloudbursts within minutes. Yet their most ingenious adaptation is nocturnal respiration: by opening microscopic leaf pores only after sunset, they absorb carbon dioxide in cool air while slashing daytime water evaporation to a fraction of normal levels.', options: ['Commercial farming methods for arid Mediterranean climates', 'How climate change is shrinking global desert ecosystems', 'Physiological mechanisms that allow desert plants to conserve scarce moisture', 'The historical discovery of medicinal compounds in cactus leaves'], correctIndex: 2, anchorQuote: 'waxy cuticles ... shallow root mats ... nocturnal respiration ... slashing daytime water evaporation', explanation: '整段列举蜡质表皮、浅根网及夜间呼吸三大生理节水机制 → 选 C。', paraphrase: { stem: 'conserve scarce moisture', match: 'slashing daytime water evaporation' } },
    { id: 'hd_04', topic: '段落主旨 · 城市声学', band: 6.0, paragraph: 'Acoustic planners once treated urban noise purely as an engineering nuisance to be blocked with higher concrete barriers along motorways. Recent surveys, however, show that adding masking sounds such as trickling fountains and rustling birch leaves improves residents’ perceived tranquillity far more effectively than cutting decibels alone.', options: ['Why highway barriers remain the cheapest construction option', 'A shift from purely blocking noise toward designing pleasant soundscapes', 'Legal penalties for late-night traffic violations in European cities', 'How bird migration patterns respond to urban street lighting'], correctIndex: 1, anchorQuote: 'once treated ... purely as an engineering nuisance ... Recent surveys, however, show adding masking sounds', explanation: 'once ... however 呈现今昔对比：从单纯隔音转向营造悦耳声景 → 选 B。', paraphrase: { stem: 'designing pleasant soundscapes', match: 'adding masking sounds such as trickling fountains ... improves perceived tranquillity' } }
  ];

  /* ==================== Xianxia Spirit-Demons & Tribulation Bosses ==================== */
  const ENEMIES = {
    listening_dictation: [
      { id: 'e_phonetic', name: '吞音魅影', subtitle: '听音心魔', hp: 52, atk: 11, badge: '闻道听音 Part 1/4', icon: 'wave', pattern: ['attack', 'shield', 'heavy'] },
      { id: 'e_double', name: '双纹傀儡', subtitle: '拼写心魔', hp: 58, atk: 12, badge: '双写字母试炼', icon: 'rune', pattern: ['shield', 'attack', 'heavy'] }
    ],
    listening_distractor: [
      { id: 'e_mimic', name: '画皮幻音妖', subtitle: '转折幻魅', hp: 56, atk: 12, badge: '破妄辩音', icon: 'mask', pattern: ['attack', 'weaken', 'heavy'] },
      { id: 'e_decoy', name: '迷耳琵琶灵', subtitle: '干扰灵妖', hp: 60, atk: 13, badge: 'Part 2/3 对话', icon: 'bell', pattern: ['shield', 'heavy', 'attack'] }
    ],
    listening_map: [
      { id: 'e_compass', name: '云雾阵灵', subtitle: '八卦迷阵', hp: 54, atk: 11, badge: '八卦寻踪 Part 2', icon: 'compass', pattern: ['attack', 'shield', 'attack'] }
    ],
    reading_tfng: [
      { id: 'e_sophist', name: '妄念书魅', subtitle: '逻辑心魔', hp: 58, atk: 12, badge: '明镜判真 T/F/NG', icon: 'scale', pattern: ['attack', 'weaken', 'heavy'] },
      { id: 'e_paradox', name: '断章墨蛟', subtitle: '残卷妖灵', hp: 62, atk: 13, badge: '原文举证', icon: 'scroll', pattern: ['shield', 'attack', 'heavy'] }
    ],
    reading_synonym: [
      { id: 'e_chameleon', name: '千面词妖', subtitle: '同义幻阵', hp: 56, atk: 11, badge: '万象同义破盾', icon: 'shield', pattern: ['shield', 'attack', 'heavy'] }
    ],
    reading_heading: [
      { id: 'e_curator', name: '迷阁守卷灵', subtitle: '主旨考官', hp: 56, atk: 12, badge: '提纲挈领', icon: 'prism', pattern: ['attack', 'shield', 'heavy'] }
    ],
    reading_summary: [
      { id: 'e_scribe', name: '残卷噬文妖', subtitle: '摘要与段配心魔', hp: 60, atk: 12, badge: '摘要精填 / 段配', icon: 'scroll', pattern: ['shield', 'attack', 'heavy'] }
    ]
  };

  const BOSSES = [
    {
      id: 'boss_echo', name: '九霄回音心魔', subtitle: '渡劫天台 · 音劫真君',
      portrait: '', icon: 'boss_echo', hp: 128, atk: 15,
      phases: ['listening_distractor', 'reading_synonym', 'listening_dictation'],
      pattern: ['shield', 'heavy', 'weaken', 'attack'],
      desc: '三重飞升雷劫：先破幻音转折，再斩万象词盾，终以闻道听写渡劫飞升！'
    },
    {
      id: 'boss_sphinx', name: '万卷悖论天妖', subtitle: '渡劫天台 · 书劫真君',
      portrait: '', icon: 'sphinx', hp: 136, atk: 16,
      phases: ['reading_tfng', 'reading_heading', 'listening_distractor'],
      pattern: ['attack', 'shield', 'heavy', 'weaken'],
      desc: '三重学术天劫：依次击破明镜判真、提纲主旨与破妄辩音！'
    }
  ];

  const MYSTERY_EVENTS = [
    {
      id: 'evt_notebook', title: '前辈飞升遗落的青玉简',
      body: '你在云海竹林古亭中拾得一枚尚有余温的剑雅修行玉简，简中封存着一件灵宝与半卷天阶仙法，但开启需耗费些许气血。',
      choices: [
        { label: '以气血温养取走本命法宝', hint: '失去 8 气血，获得 1 件随机法宝与 +20 修为', effect: 'relic_for_hp' },
        { label: '参悟天阶仙法残页', hint: '失去 6 气血，将 1 张天阶传说卡收入牌库并 +15 修为', effect: 'legendary_card' },
        { label: '静坐亭中吐纳灵气', hint: '恢复 18 气血并获得 +15 修为', effect: 'heal_small' }
      ]
    },
    {
      id: 'evt_gramophone', title: '风铃古塔中的清音玉磬',
      body: '古塔檐下悬着九枚青玉风铃，随风奏出清晰悠扬的英伦雅音。静心听风可精进听音剑意，亦可采撷塔底灵石。',
      choices: [
        { label: '听风悟道，淬炼耳识', hint: '听力神识 +3，习得「回音慢诀+」并 +20 修为', effect: 'buff_listening' },
        { label: '采撷古塔灵脉晶石', hint: '立刻获得 +75 灵石', effect: 'gold_big' },
        { label: '借风息调养气海', hint: '恢复 14 气血并 +10 修为', effect: 'heal_tiny' }
      ]
    },
    {
      id: 'evt_archive_lamp', title: '藏经阁的青莲灵灯',
      body: '青莲灵灯照亮满壁同义真经。投入灵石续燃灯芯可令阅读剑意大增，或借灵火直接淬炼两门已有仙法。',
      choices: [
        { label: '投入 45 灵石续燃灵灯', hint: '阅读神识 +3，习得「同义穿云+」并 +25 修为', effect: 'buff_reading_cost' },
        { label: '借青莲灵火精炼仙法', hint: '免费随机强化牌库中 2 张仙法卡牌（+）', effect: 'upgrade_two' }
      ]
    }
  ];

  global.SpireData = {
    REALMS: REALMS,
    CARDS: CARDS,
    ARCHETYPES: ARCHETYPES,
    RELICS: RELICS,
    POTIONS: POTIONS,
    DICTATION_BANK: DICTATION_BANK,
    DISTRACTOR_BANK: DISTRACTOR_BANK,
    MAP_BANK: MAP_BANK,
    TFNG_BANK: TFNG_BANK,
    SYNONYM_BANK: SYNONYM_BANK,
    HEADING_BANK: HEADING_BANK,
    SUMMARY_BANK: [],
    ENEMIES: ENEMIES,
    BOSSES: BOSSES,
    MYSTERY_EVENTS: MYSTERY_EVENTS
  };
})(window);
