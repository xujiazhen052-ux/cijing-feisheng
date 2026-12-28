(function (global) {
  'use strict';

  const Data = global.SpireData;
  if (!Data) return;

  /* ==================== Latest Cambridge 21 / 20 / 19 Listening Dictation (Verified Real MP3 Clips) ==================== */
  const LATEST_DICTATION = [
    {
      id: 'c21_t1p1_01', sourceTag: '剑21 T1·P1', bookNum: 21, isLatest: true,
      audioId: 'c21_t1_p1', startSec: 161, endSec: 173, accentLabel: '剑21真题原声 · 英音',
      part: 'Part 1', topic: '帆船课程咨询 (Oyster Bay Sailing Club)', band: 6.0,
      sentenceBefore: 'Maximum number of people in a beginner sailing group: ',
      sentenceAfter: '.',
      wordLimit: 'ONE WORD AND/OR A NUMBER',
      spoken: "You'd be in a small group, usually about eight people, but no more than 10, and everyone's always very friendly.",
      answers: ['10', 'ten'], displayAnswer: '10', trapType: '数字上限干扰',
      hint: '先提 usually about eight 作为常规人数干扰，随后 but no more than 给出真正上限',
      explanation: '剑21 T1P1 真题原声第 1 题：usually about eight 为常见人数干扰项，but no more than 10 精准对应 Maximum number → 10。',
      paraphrase: { stem: 'maximum number of people', match: 'no more than 10' },
      analysis: {
        locate: '定位词：Maximum number / group。原声（02:41–02:53）："usually about eight people, but no more than 10."',
        paraphrase: 'Maximum number ↔ no more than；small group ↔ beginner sailing group。',
        trap: '【排雷】Part 1 第一题高频“先报常规均值（8），再用 but no more than 切到真正上限（10）”陷阱，听到数字切忌抢填。'
      }
    },
    {
      id: 'c21_t1p1_02', sourceTag: '剑21 T1·P1', bookNum: 21, isLatest: true,
      audioId: 'c21_t1_p1', startSec: 187, endSec: 204, accentLabel: '剑21真题原声 · 英音',
      part: 'Part 1', topic: '帆船课程 · 一级理论内容', band: 6.0,
      sentenceBefore: 'Level 1 sailing theory includes learning about the tides and the ',
      sentenceAfter: '.',
      wordLimit: 'ONE WORD ONLY',
      spoken: 'This is a mix of theory and practical skills. So you learn about things like the weather, which is obviously really important, and also the tides.',
      answers: ['weather'], displayAnswer: 'weather', trapType: '语序倒置+同音拼写',
      hint: '注意原声先说 weather 再提 tides（语序与题干相反），且勿错拼为 whether',
      explanation: '剑21 T1P1 真题原声第 2 题：录音按 "the weather ... and also the tides" 顺序播报，与题干并列语序倒置，答案 weather。',
      paraphrase: { stem: 'includes learning about', match: 'you learn about things like' },
      analysis: {
        locate: '定位词：theory / tides。原声（03:07–03:24）："learn about things like the weather... and also the tides."',
        paraphrase: 'includes learning about ↔ learn about things like。',
        trap: '【排雷】并列结构常考“答案先出、定位词后出”的倒置陷阱，且同音异形词 weather（天气）与 whether（是否）切勿混淆。'
      }
    },
    {
      id: 'c21_t1p1_03', sourceTag: '剑21 T1·P1', bookNum: 21, isLatest: true,
      audioId: 'c21_t1_p1', startSec: 240, endSec: 259, accentLabel: '剑21真题原声 · 英音',
      part: 'Part 1', topic: '帆船课程 · 教材发放', band: 6.0,
      sentenceBefore: 'Included in the course fee is a useful ',
      sentenceAfter: ' explaining sailing terminology.',
      wordLimit: 'ONE WORD ONLY',
      spoken: "Yes, everything's included, and you also get a really good dictionary explaining all the sailing terminology.",
      answers: ['dictionary'], displayAnswer: 'dictionary', trapType: '高频易漏音节拼写',
      hint: 'dic-tion-a-ry，别漏掉倒数第二个弱读元音 a',
      explanation: '剑21 T1P1 真题原声第 5 题：really good = useful，原词出现 dictionary（注意 -tionary 结构）。',
      paraphrase: { stem: 'a useful ... included', match: "everything's included, and you also get a really good dictionary" },
      analysis: {
        locate: '定位词：included / sailing terminology。原声（04:00–04:19）："a really good dictionary explaining all the sailing terminology."',
        paraphrase: 'useful ↔ really good；included in the fee ↔ everything is included, and you also get。',
        trap: '【精讲点拨】英音快读时 dictionary 中间的 a 几乎吞音，极易错拼成 dictionry 或 dictonary。'
      }
    },
    {
      id: 'c21_t1p1_04', sourceTag: '剑21 T1·P1', bookNum: 21, isLatest: true,
      audioId: 'c21_t1_p1', startSec: 259, endSec: 268, accentLabel: '剑21真题原声 · 英音',
      part: 'Part 1', topic: '帆船课程 · 结业凭证', band: 6.0,
      sentenceBefore: 'On completion of the Level 1 course, learners receive a ',
      sentenceAfter: '.',
      wordLimit: 'ONE WORD ONLY',
      spoken: "And on completion of the course, you get a certificate. Then you're ready to move on to the level two course.",
      answers: ['certificate'], displayAnswer: 'certificate', trapType: '长词拼写',
      hint: 'cer-ti-fi-cate，注意开头 c 与中间 -ti-fi- 拼写',
      explanation: '剑21 T1P1 真题原声第 6 题：on completion of the course 直接锚定，receive = get，填 certificate。',
      paraphrase: { stem: 'learners receive', match: 'you get' },
      analysis: {
        locate: '定位词：on completion of the course。原声（04:19–04:28）："And on completion of the course, you get a certificate."',
        paraphrase: 'learners receive ↔ you get。',
        trap: '【排雷】certificate 为剑雅 Part 1/3 必考高频词，常被误拼为 certifacate 或 sertificate。'
      }
    },
    {
      id: 'c21_t1p1_05', sourceTag: '剑21 T1·P1', bookNum: 21, isLatest: true,
      audioId: 'c21_t1_p1', startSec: 360, endSec: 379, accentLabel: '剑21真题原声 · 英音',
      part: 'Part 1', topic: '帆船课程 · 课前预习', band: 6.5,
      sentenceBefore: 'Before starting, learners are recommended to watch some online training ',
      sentenceAfter: '.',
      wordLimit: 'ONE WORD ONLY',
      spoken: "I recommend you watch some videos we use for training. They're available online. I can send you the link.",
      answers: ['videos'], displayAnswer: 'videos', trapType: '单复数 -s',
      hint: '空前有 some 且无冠词 a，必须加复数 -s：videos',
      explanation: '剑21 T1P1 真题原声第 9 题：recommend you watch some videos 精准定位，漏 -s 直接失分！',
      paraphrase: { stem: 'online training', match: "we use for training. They're available online" },
      analysis: {
        locate: '定位词：recommended to watch / training。原声（06:00–06:19）："I recommend you watch some videos we use for training."',
        paraphrase: 'online training ... ↔ videos we use for training. They are available online。',
        trap: '【单复数铁律】空前见 some 修饰可数名词，99% 需填复数形式（videos），勿写成 video。'
      }
    },
    {
      id: 'c21_t1p1_06', sourceTag: '剑21 T1·P1', bookNum: 21, isLatest: true,
      audioId: 'c21_t1_p1', startSec: 381, endSec: 396, accentLabel: '剑21真题原声 · 英音',
      part: 'Part 1', topic: '帆船俱乐部设施', band: 6.0,
      sentenceBefore: 'There are plenty of ',
      sentenceAfter: ' available in the changing rooms.',
      wordLimit: 'ONE WORD ONLY',
      spoken: "I'm just wondering if there are lockers for people to use? Yes, there are plenty in the changing rooms.",
      answers: ['lockers'], displayAnswer: 'lockers', trapType: '问答切分+单复数 -s',
      hint: '答案由提问方先说出，回答方用 there are plenty 确认；plenty of 后必填复数 lockers',
      explanation: '剑21 T1P1 真题原声第 10 题：典型“提问方抛出答案词 lockers，回答方肯定确认”的 Part 1 双人互动题。',
      paraphrase: { stem: 'available in the changing rooms', match: 'for people to use ... plenty in the changing rooms' },
      analysis: {
        locate: '定位词：plenty / changing rooms。原声（06:21–06:36）："if there are lockers for people to use? — Yes, there are plenty in the changing rooms."',
        paraphrase: 'available ↔ for people to use。',
        trap: '【对话听题心法】不要只听客服回答！Part 1 经常由咨询者说出名词（lockers），客服只答 "Yes, there are plenty"。'
      }
    },
    {
      id: 'c21_t1p4_01', sourceTag: '剑21 T1·P4', bookNum: 21, isLatest: true,
      audioId: 'c21_t1_p4', startSec: 200, endSec: 223, accentLabel: '剑21真题原声 · 学术英音',
      part: 'Part 4', topic: '橡胶来源 (Sources of rubber)', band: 6.5,
      sentenceBefore: 'Para rubber trees cannot grow in far northern or southern regions, only around the ',
      sentenceAfter: '.',
      wordLimit: 'ONE WORD ONLY',
      spoken: "And also, the rubber tree's very choosy about where it grows. The result is that it can't be grown in the northern or southern parts of the globe, only around the equator.",
      answers: ['equator'], displayAnswer: 'equator', trapType: '地理高频学术词',
      hint: '赤道：e-qua-tor（结尾是 -or 不是 -er）',
      explanation: '剑21 T1P4 真题原声第 34 题：parts of the globe = regions，only around the 引出地理词 equator。',
      paraphrase: { stem: 'far northern or southern regions', match: 'northern or southern parts of the globe' },
      analysis: {
        locate: '定位词：northern or southern / only around the。原声（03:20–03:43）："only around the equator."',
        paraphrase: 'regions ↔ parts of the globe；cannot grow ↔ can\'t be grown。',
        trap: '【拼写雷区】注意赤道 equator 结尾为 -or，不要错写成 equater，也别把前面的 altitude 误当答案。'
      }
    },
    {
      id: 'c21_t1p4_02', sourceTag: '剑21 T1·P4', bookNum: 21, isLatest: true,
      audioId: 'c21_t1_p4', startSec: 302, endSec: 316, accentLabel: '剑21真题原声 · 学术英音',
      part: 'Part 4', topic: '橡胶来源 · 生态病害', band: 6.5,
      sentenceBefore: 'The most dangerous threat that destroyed large numbers of rubber trees in Brazil is a ',
      sentenceAfter: '.',
      wordLimit: 'ONE WORD ONLY',
      spoken: 'The most dangerous threat is a fungus, which destroyed large numbers of rubber trees in Brazil, and which could cause devastation to plantations worldwide.',
      answers: ['fungus'], displayAnswer: 'fungus', trapType: '生物高频词',
      hint: '真菌单数：fun-gus（空前有冠词 a）',
      explanation: '剑21 T1P4 真题原声第 36 题：The most dangerous threat 直接定位，空前有 a 必填单数 fungus。',
      paraphrase: { stem: 'most dangerous threat ... destroyed', match: 'most dangerous threat is a fungus, which destroyed' },
      analysis: {
        locate: '定位词：most dangerous threat / Brazil。原声（05:02–05:16）："The most dangerous threat is a fungus, which destroyed large numbers of rubber trees in Brazil."',
        paraphrase: 'which 定语从句前置为题干定语 that destroyed...，答案位于主句表语。',
        trap: '【词性单复数】空前有不定冠词 a，必须填单数 fungus，切勿填复数 fungi；且答案出现在 Brazil 之前，切忌等听完 Brazil 才动笔。'
      }
    },
    {
      id: 'c21_t1p4_03', sourceTag: '剑21 T1·P4', bookNum: 21, isLatest: true,
      audioId: 'c21_t1_p4', startSec: 408, endSec: 424, accentLabel: '剑21真题原声 · 学术英音',
      part: 'Part 4', topic: '橡胶替代作物 · 蒲公英', band: 6.5,
      sentenceBefore: 'When dandelions are pulled up and cut open, rubber is found inside their ',
      sentenceAfter: '.',
      wordLimit: 'ONE WORD ONLY',
      spoken: "It's a wild plant with yellow flowers that we normally regard as a weed when we see it in our gardens. But when it's pulled up and its roots cut open, they're found to contain rubber.",
      answers: ['roots'], displayAnswer: 'roots', trapType: '同音词 + 复数 -s',
      hint: '植物根系复数 roots（区分同音词 routes）',
      explanation: '剑21 T1P4 真题原声第 39 题：pulled up and its roots cut open 精准定位，found to contain rubber 对应 rubber is found inside。',
      paraphrase: { stem: 'rubber is found inside', match: "they're found to contain rubber" },
      analysis: {
        locate: '定位词：pulled up / cut open / contain rubber。原声（06:48–07:04）："when it\'s pulled up and its roots cut open, they\'re found to contain rubber."',
        paraphrase: 'dandelions ↔ a wild plant with yellow flowers / weed；found inside ↔ found to contain。',
        trap: '【同音排雷】英音中 roots（根）与 routes（路线）同音，必须靠植物 pulled up 语境秒判复数 roots。'
      }
    },
    {
      id: 'c20_t1p1_01', sourceTag: '剑20 T1·P1', bookNum: 20, isLatest: true,
      audioId: 'c20_t1_p1', startSec: 306, endSec: 324, accentLabel: '剑20真题原声 · 英音',
      part: 'Part 1', topic: '餐厅推荐 (Restaurant Recommendations)', band: 6.0,
      sentenceBefore: 'Name of the recommended top-floor hotel restaurant: The ',
      sentenceAfter: '.',
      wordLimit: 'ONE WORD ONLY',
      spoken: "I've just thought of another idea. Have you been to the Audley? No, don't think I've heard of it. How's it spelt? A-U-D-L-E-Y.",
      answers: ['audley'], displayAnswer: 'Audley', trapType: '字母拼读专有名词',
      hint: '紧盯逐字母拼读：A-U-D-L-E-Y（首音节为 A-U）',
      explanation: '剑20 T1P1 真题原声第 5 题：经典字母听写餐厅名 The Audley，重点盯紧 A/E/U 易混元音。',
      paraphrase: { stem: 'recommended restaurant', match: 'thought of another idea. Have you been to the Audley?' },
      analysis: {
        locate: '定位词：How\'s it spelt?。原声（05:06–05:24）："Have you been to the Audley? ... A-U-D-L-E-Y."',
        paraphrase: '专有名词直出拼读，无需同义替换，重在零延迟跟写字母。',
        trap: '【拼读心法】Part 1 出现 How\'s it spelt 时立刻提笔跟字母，警惕英音中 A 与 E、U 与 O、L 与 R 听混。'
      }
    },
    {
      id: 'c20_t1p4_01', sourceTag: '剑20 T1·P4', bookNum: 20, isLatest: true,
      audioId: 'c20_t1_p4', startSec: 143, endSec: 155, accentLabel: '剑20真题原声 · 学术英音',
      part: 'Part 4', topic: '城市河流复兴 (Role of urban rivers)', band: 6.5,
      sentenceBefore: 'Other types of pollution increased as riverside ',
      sentenceAfter: ' discharged waste materials into the water.',
      wordLimit: 'ONE WORD ONLY',
      spoken: 'In addition, other types of pollution increased as factories were built beside the river and discharged their waste materials into the water.',
      answers: ['factories'], displayAnswer: 'factories', trapType: '复数变 y 为 ies',
      hint: 'factory 复数变形：fac-to-ries（切勿写成 factorys）',
      explanation: '剑20 T1P4 真题原声第 31 题：built beside the river = riverside，后接 discharged waste materials，填复数 factories。',
      paraphrase: { stem: 'riverside', match: 'built beside the river' },
      analysis: {
        locate: '定位词：other types of pollution / waste materials。原声（02:23–02:35）："as factories were built beside the river and discharged their waste materials."',
        paraphrase: 'riverside ↔ built beside the river。',
        trap: '【复数变形】注意辅音+y 结尾名词变复数改 y 为 ies（factories），且答案出现在 discharged 之前。'
      }
    },
    {
      id: 'c20_t1p4_02', sourceTag: '剑20 T1·P4', bookNum: 20, isLatest: true,
      audioId: 'c20_t1_p4', startSec: 359, endSec: 380, accentLabel: '剑20真题原声 · 学术英音',
      part: 'Part 4', topic: '城市河流复兴 · 末端货运', band: 6.5,
      sentenceBefore: 'In the future, the final stage of riverside parcel delivery could even be carried out by ',
      sentenceAfter: '.',
      wordLimit: 'ONE WORD ONLY',
      spoken: "When the barge docks at the riverside, the parcels could be taken the last few kilometres on cargo bikes, and in future, the final stage could even be carried out by drone, although at present, this isn't allowed.",
      answers: ['drone'], displayAnswer: 'drone', trapType: '现今与未来时间干扰',
      hint: '排除现在已用的 cargo bikes，捕捉 in future + carried out by 后的单数词',
      explanation: '剑20 T1P4 真题原声第 40 题：cargo bikes 为当前做法干扰，in future + carried out by 精准定位单数 drone。',
      paraphrase: { stem: 'parcel delivery', match: 'parcels could be taken ... to their final destination' },
      analysis: {
        locate: '定位词：in the future / final stage / carried out by。原声（05:59–06:20）："in future, the final stage could even be carried out by drone."',
        paraphrase: 'by + 交通/运载工具（by drone）不用冠词，直接填原词单数。',
        trap: '【时间轴排雷】Part 4 收尾题常考“现状（cargo bikes）vs 未来（drone）”时间对比，切勿误填 bikes。'
      }
    },
    {
      id: 'c19_t1p1_01', sourceTag: '剑19 T1·P1 · 精讲', bookNum: 19, isLatest: true,
      audioId: 'c19_t1_p1', startSec: 130, endSec: 138, accentLabel: '剑19真题原声 · 英音',
      part: 'Part 1', topic: '欣钦布鲁克郊野公园 (Hinchingbrooke Park)', band: 6.0,
      sentenceBefore: 'Altogether, Hinchingbrooke Country Park covers ',
      sentenceAfter: ' hectares.',
      wordLimit: 'A NUMBER',
      spoken: "Of course. Altogether, the park covers 170 acres. That's 69 hectares.",
      answers: ['69', 'sixty-nine'], displayAnswer: '69', trapType: '剑19精讲 · 单位换算干扰',
      hint: '排除英亩数 170 acres，捕捉 hectares 前的数字',
      explanation: '剑19 T1P1 真题原声第 1 题（融合剑19无水印精讲）：先报 170 acres（英亩）设障，随后换算为 69 hectares（公顷）。',
      paraphrase: { stem: 'covers ... hectares', match: "covers 170 acres. That's 69 hectares" },
      analysis: {
        locate: '【剑19精讲定位】定位词 covers / hectares。原声（02:10–02:18）："the park covers 170 acres. That\'s 69 hectares."',
        paraphrase: '空后单位已给出 hectares，只需填写纯数字 69。',
        trap: '【剑19无水印精讲点拨】审题务必盯紧空后单位词！听到 170 别急着下笔，其单位是 acres 而非题目要求的 hectares。'
      }
    },
    {
      id: 'c19_t1p1_02', sourceTag: '剑19 T1·P1 · 精讲', bookNum: 19, isLatest: true,
      audioId: 'c19_t1_p1', startSec: 378, endSec: 385, accentLabel: '剑19真题原声 · 英音',
      part: 'Part 1', topic: '欣钦布鲁克公园 · 随行费用', band: 6.0,
      sentenceBefore: 'During a full-day school visit, there is no charge for ',
      sentenceAfter: ' and other adults.',
      wordLimit: 'ONE WORD ONLY',
      spoken: "There's no charge for leaders and other adults, as many as you want to bring.",
      answers: ['leaders'], displayAnswer: 'leaders', trapType: '剑19精讲 · 复数 -s',
      hint: '与并列词 other adults 保持复数一致：leaders',
      explanation: '剑19 T1P1 真题原声第 10 题（融合剑19无水印精讲）：there\'s no charge for 直出复数名词 leaders。',
      paraphrase: { stem: 'no charge for', match: "There's no charge for" },
      analysis: {
        locate: '【剑19精讲定位】定位词 no charge / other adults。原声（06:18–06:25）："There\'s no charge for leaders and other adults."',
        paraphrase: 'and 连接前后并列身份名词，单复数必须一致（leaders and other adults）。',
        trap: '【剑19无水印精讲点拨】Part 1 收尾第 10 题常考身份复数名词（leaders / visitors / volunteers），漏 -s 是 5.5 卡分元凶。'
      }
    }
  ];

  /* ==================== Latest Cambridge 21 Listening Part 2 Distractors (Verified Real MP3 Clips) ==================== */
  const LATEST_DISTRACTORS = [
    {
      id: 'c21_t1p2_q11', sourceTag: '剑21 T1·P2', bookNum: 21, isLatest: true,
      audioId: 'c21_t1_p2', startSec: 105, endSec: 127, accentLabel: '剑21真题原声 · 英音',
      part: 'Part 2', topic: '影视化妆实习 (Working as a makeup trainee)', band: 6.5,
      question: 'What should trainees always expect to get when working on low budget short films?',
      lines: [
        { speaker: 'Speaker', text: "When you start out on low-budget short films, you'll probably be working for free rather than getting a minimum wage.", isTurnSignal: false },
        { speaker: 'Speaker', text: "However, make sure your transport costs are covered by the production team.", isTurnSignal: true },
        { speaker: 'Speaker', text: "And remember, there's very unlikely to be any catering provided on set, so bring plenty of food.", isTurnSignal: false }
      ],
      options: ['travel expenses', 'a minimum wage', 'meals', 'free accommodation'],
      correctIndex: 0, turnSignalWord: 'Make sure / transport costs',
      trapExplanation: '剑21 T1P2 原声第 11 题：working for free 排除 minimum wage，very unlikely to be any catering 排除 meals，Make sure your transport costs are covered = travel expenses（选 A）。',
      paraphrase: { stem: 'travel expenses', match: 'transport costs are covered' },
      analysis: {
        locate: '定位词：low-budget short films。原声（01:45–02:07）："Make sure your transport costs are covered... very unlikely to be any catering provided."',
        paraphrase: 'travel expenses ↔ transport costs；always expect to get ↔ make sure ... are covered；meals ↔ catering。',
        trap: '【排雷】catering（餐饮）被 very unlikely 否定，切忌听到 food/catering 就误选 meals！'
      }
    },
    {
      id: 'c21_t1p2_q12', sourceTag: '剑21 T1·P2', bookNum: 21, isLatest: true,
      audioId: 'c21_t1_p2', startSec: 128, endSec: 161, accentLabel: '剑21真题原声 · 英音',
      part: 'Part 2', topic: '大制作片场体验 (Makeup trainee)', band: 6.5,
      question: 'According to the speaker, on big budget films trainees may get experience of',
      lines: [
        { speaker: 'Speaker', text: 'On big-budget films, makeup and hair styling are separate departments, so trainees will not usually style hair.', isTurnSignal: false },
        { speaker: 'Speaker', text: "Instead, you're likely to get the opportunity to work with a range of age groups as well as different ethnicities.", isTurnSignal: true },
        { speaker: 'Speaker', text: "Doing makeup for special effects is highly specialised, so don't expect to get involved in that as a trainee.", isTurnSignal: false }
      ],
      options: ['makeup for special effects', 'working with different ethnicities', 'creating a variety of hair styles', 'designing period costumes'],
      correctIndex: 1, turnSignalWord: "separate departments / you're likely to get",
      trapExplanation: '剑21 T1P2 原声第 12 题：hair styling 被 separate departments 排除，special effects 被 highly specialised, don\'t expect 排除；likely to get the opportunity 引出 working with different ethnicities（选 B）。',
      paraphrase: { stem: 'may get experience of', match: 'likely to get the opportunity to' },
      analysis: {
        locate: '定位词：big-budget films。原声（02:08–02:41）："likely to get the opportunity to work with a range of age groups as well as different ethnicities."',
        paraphrase: 'may get experience of ↔ likely to get the opportunity to。',
        trap: '【排雷】三个选项全部在原声中出现：A（special effects）用 don\'t expect 否决，C（hair styling）用 separate departments 否决，只有 B 被肯定。'
      }
    },
    {
      id: 'c21_t1p2_q13', sourceTag: '剑21 T1·P2', bookNum: 21, isLatest: true,
      audioId: 'c21_t1_p2', startSec: 161, endSec: 190, accentLabel: '剑21真题原声 · 英音',
      part: 'Part 2', topic: '片场真实挑战 (Makeup trainee)', band: 6.5,
      question: 'The speaker says a problem for makeup artists is',
      lines: [
        { speaker: 'Speaker', text: "There are very few times when you'll be bored waiting around with nothing to do.", isTurnSignal: false },
        { speaker: 'Speaker', text: "Top makeup artists have to stay professional, even when they're working with directors who are impatient or unhappy with the makeup artist's work.", isTurnSignal: true },
        { speaker: 'Speaker', text: "Always follow your supervisor's lead and stay calm under pressure.", isTurnSignal: false }
      ],
      options: ['dealing with difficult directors', 'being shouted at by their supervisor', 'waiting around for hours doing nothing', 'working outdoors in freezing rain'],
      correctIndex: 0, turnSignalWord: 'very few times / even when',
      trapExplanation: '剑21 T1P2 原声第 13 题：waiting around 被 very few times 否定，supervisor 是正面示范（follow lead），directors who are impatient or unhappy = difficult directors（选 A）。',
      paraphrase: { stem: 'difficult directors', match: "directors who are impatient or unhappy with the makeup artist's work" },
      analysis: {
        locate: '定位词：directors / supervisor / bored。原声（02:41–03:10）："working with directors who are impatient or unhappy with the makeup artist\'s work."',
        paraphrase: 'difficult directors ↔ directors who are impatient or unhappy；waiting around doing nothing ↔ bored（被 very few times 否定）。',
        trap: '【排雷】听到 supervisor 一词千万别乱选 B，原声说的是 follow your supervisor\'s lead（跟着主管学），并未说被主管吼！'
      }
    },
    {
      id: 'c21_t1p2_q14', sourceTag: '剑21 T1·P2', bookNum: 21, isLatest: true,
      audioId: 'c21_t1_p2', startSec: 191, endSec: 215, accentLabel: '剑21真题原声 · 英音',
      part: 'Part 2', topic: '初遇知名演员 (Makeup trainee)', band: 6.0,
      question: 'How did the speaker feel when she met famous actors for the first time?',
      lines: [
        { speaker: 'Speaker', text: 'People often ask what it was like working up close with famous actors for the first time.', isTurnSignal: false },
        { speaker: 'Speaker', text: 'At first I found it completely overwhelming and could hardly speak—I was so in awe.', isTurnSignal: true },
        { speaker: 'Speaker', text: "Fortunately they turned out to be really friendly, so I wasn't disappointed at all.", isTurnSignal: false }
      ],
      options: ['very shy', 'very proud', 'very disappointed', 'deeply annoyed'],
      correctIndex: 0, turnSignalWord: 'At first / could hardly speak',
      trapExplanation: '剑21 T1P2 原声第 14 题：At first I found it overwhelming and could hardly speak（紧张得说不出话）精准同义替换 very shy（选 A）。',
      paraphrase: { stem: 'very shy', match: 'overwhelming and could hardly speak, so in awe' },
      analysis: {
        locate: '定位词：famous actors / first time。原声（03:11–03:35）："At first I found it overwhelming and could hardly speak. I was so in awe."',
        paraphrase: 'very shy ↔ could hardly speak / overwhelming / in awe。',
        trap: '【排雷】雅思听力情感题极少照搬原词 shy，必用行为描写（could hardly speak）进行具象化同义替换！'
      }
    },
    {
      id: 'c21_t1p2_q16', sourceTag: '剑21 T1·P2', bookNum: 21, isLatest: true,
      audioId: 'c21_t1_p2', startSec: 239, endSec: 263, accentLabel: '剑21真题原声 · 英音',
      part: 'Part 2', topic: '作品集建议 (Creating a portfolio)', band: 6.5,
      question: 'What advice does the speaker give about creating a portfolio?',
      lines: [
        { speaker: 'Speaker', text: 'When putting together your makeup portfolio, take photos of your best looks on set.', isTurnSignal: false },
        { speaker: 'Speaker', text: "However, remember you'll need to get approval from the makeup designer in charge of the department first.", isTurnSignal: true },
        { speaker: 'Speaker', text: "And as you'll be sending your portfolio digitally, you won't need to get photos printed.", isTurnSignal: false }
      ],
      options: ['Keep print and digital photos', 'Only include a small selection of photos', 'Get permission to use photos', 'Hire a studio photographer'],
      correctIndex: 2, turnSignalWord: "remember you'll need to get approval",
      trapExplanation: '剑21 T1P2 原声第 16 题：won\'t need to get photos printed 直接排除 A，remember you\'ll need to get approval = Get permission to use photos（选 C）。',
      paraphrase: { stem: 'get permission to use photos', match: 'get approval from the makeup designer in charge' },
      analysis: {
        locate: '定位词：portfolio / photos。原声（03:59–04:23）："remember you\'ll need to get approval from the makeup designer... won\'t need to get photos printed."',
        paraphrase: 'get permission ↔ get approval；print photos 被 won\'t need 否定。',
        trap: '【精讲点拨】Part 2 建议类单选题常以 remember you\'ll need to / make sure 引出真答案，后接 won\'t need 排掉强干扰项。'
      }
    }
  ];

  /* ==================== Latest Cambridge 21 / 20 / 19 Reading T/F/NG Passages ==================== */
  const LATEST_TFNG = [
    {
      id: 'c21_t1r1', sourceTag: '剑21 T1·R1', bookNum: 21, isLatest: true,
      topic: '威尔士艺术收藏姐妹 · 剑21真题', title: 'Gwendoline and Margaret Davies: Art Collectors of Wales', band: 6.5,
      sentences: [
        { idx: 1, text: 'In the early twentieth century, Welsh sisters Gwendoline and Margaret Davies inherited an immense industrial fortune from their grandfather’s coal and railway enterprises.' },
        { idx: 2, text: 'Guided by adviser Hugh Blaker, they began purchasing bold French Impressionist paintings by Monet, Renoir and Cézanne at a time when British museums largely dismissed modern French art.' },
        { idx: 3, text: 'During the First World War, the sisters paused their art acquisitions to fund and personally operate a canteen in France serving thousands of exhausted Allied soldiers.' },
        { idx: 4, text: 'Unlike many wealthy collectors who kept masterpieces locked in private mansions, the Davies sisters regularly lent canvases to public galleries across Britain so ordinary citizens could enjoy them.' },
        { idx: 5, text: 'Upon their deaths, they bequeathed more than two hundred and sixty works to the National Museum of Wales, transforming Cardiff into a celebrated centre for Impressionist art.' }
      ],
      claims: [
        {
          id: 'c21_t1r1_c1',
          statement: 'When the Davies sisters started buying French Impressionist paintings, most British art institutions showed little enthusiasm for that movement.',
          verdict: 'TRUE', evidenceIdx: 2,
          stemTerm: 'most British art institutions showed little enthusiasm',
          passageTerm: 'British museums largely dismissed modern French art',
          explanation: '剑21 T1R1 精析：句 2 中 British museums largely dismissed 精准同义替换 most British art institutions showed little enthusiasm → TRUE。',
          analysis: {
            locate: '定位词：French Impressionist / British。证据在句 [2]："at a time when British museums largely dismissed modern French art."',
            paraphrase: 'most British art institutions ↔ British museums；showed little enthusiasm ↔ largely dismissed。',
            trap: '【判断锚点】dismissed（轻视、不屑一顾）完美对应 showed little enthusiasm，属于典型的程度与态度同义转换。'
          }
        },
        {
          id: 'c21_t1r1_c2',
          statement: 'The Davies sisters continued expanding their art collection aggressively throughout the First World War.',
          verdict: 'FALSE', evidenceIdx: 3,
          stemTerm: 'continued expanding their art collection throughout WWI',
          passageTerm: 'paused their art acquisitions to fund and personally operate a canteen',
          explanation: '剑21 T1R1 精析：句 3 明确指出一战期间两姐妹暂停了艺术品收购（paused their art acquisitions），与题干 continued expanding 直接矛盾 → FALSE。',
          analysis: {
            locate: '定位词：First World War。证据在句 [3]："paused their art acquisitions to fund and operate a canteen."',
            paraphrase: 'expanding their art collection ↔ art acquisitions；反义词冲突：continued ↔ paused。',
            trap: '【F vs NG 分水岭】原文明确写出相反动作 paused（暂停），构成事实矛盾，必判 FALSE。'
          }
        },
        {
          id: 'c21_t1r1_c3',
          statement: 'Gwendoline Davies preferred Cézanne’s landscapes over the portraits painted by Renoir.',
          verdict: 'NOT GIVEN', evidenceIdx: null,
          stemTerm: 'preferred Cézanne’s landscapes over Renoir',
          passageTerm: '全文仅并列提及购入两位画家作品，未比较个人偏好',
          explanation: '剑21 T1R1 精析：句 2 仅并列提及购入 Monet, Renoir and Cézanne，从未比较 Gwendoline 更偏爱哪一位 → NOT GIVEN。',
          analysis: {
            locate: '扫描定位 Cézanne 与 Renoir 出现在句 [2]，但仅作为并列购藏画家名单。',
            paraphrase: '无比较关系（prefer A over B 在原文中完全缺失）。',
            trap: '【高频 NOT GIVEN 模板】原文并列提 A 和 B，题干硬造“更偏爱 A 胜过 B”的比较级，直接判 NOT GIVEN！'
          }
        }
      ]
    },
    {
      id: 'c20_t1r1', sourceTag: '剑20 T1·R1', bookNum: 20, isLatest: true,
      topic: '新西兰鸮鹦鹉保护 · 剑20真题', title: 'The kākāpō: Saving a Flightless Parrot', band: 6.5,
      sentences: [
        { idx: 1, text: 'Before humans arrived, the flightless kākāpō was common throughout New Zealand’s forests, but Polynesian settlers hunted it for meat and feathers and brought dogs and rats that preyed on it.' },
        { idx: 2, text: 'By the time European colonisers arrived in the early 1800s, the fall in kākāpō numbers had already confined the bird to the central North Island and forested parts of the South Island.' },
        { idx: 3, text: 'In 1894, conservationist Richard Henry relocated several hundred kākāpō to predator-free Resolution Island, yet stoats swam there within six years and destroyed the relocated population.' },
        { idx: 4, text: 'Between 1949 and 1973, the New Zealand Wildlife Service carried out over sixty expeditions in Fiordland; six birds were captured, but none were females and all but one soon died in captivity.' },
        { idx: 5, text: 'In 1977, a population of roughly two hundred individuals was spotted on Rakiura, an island free of stoats, and in 1980 researchers confirmed that females were present there too.' }
      ],
      claims: [
        {
          id: 'c20_t1r1_c1',
          statement: 'Richard Henry’s 1894 transfer of kākāpō to Resolution Island permanently protected the birds from mammalian predators.',
          verdict: 'FALSE', evidenceIdx: 3,
          stemTerm: 'permanently protected from mammalian predators',
          passageTerm: 'stoats swam there within six years and destroyed the relocated population',
          explanation: '剑20 T1R1 精析：句 3 明确指出六年之内白鼬（stoats）就游上岛摧毁了迁入种群，与 permanently protected 直接矛盾 → FALSE。',
          analysis: {
            locate: '定位词：1894 / Richard Henry / Resolution Island。证据在句 [3]。',
            paraphrase: 'transfer ↔ relocated；反义冲突：permanently protected ↔ stoats arrived within six years and destroyed。',
            trap: '【绝对词警报】题干出现 permanently（永久地），原文用 yet 转折说明仅维持六年便失败，必判 FALSE。'
          }
        },
        {
          id: 'c20_t1r1_c2',
          statement: 'None of the six kākāpō caught during the 1949–1973 Fiordland expeditions were female.',
          verdict: 'TRUE', evidenceIdx: 4,
          stemTerm: 'None of the six ... were female',
          passageTerm: 'six birds were captured, but none were females',
          explanation: '剑20 T1R1 精析：句 4 原文明言 six birds were captured, but none were females，完全一致 → TRUE。',
          analysis: {
            locate: '定位词：1949–1973 / six / Fiordland。证据在句 [4]。',
            paraphrase: 'caught ↔ captured；none were female ↔ none were females。',
            trap: '【细节核验】数字与时间定位最快，核实否定词 none 与原文一致后放心判 TRUE。'
          }
        },
        {
          id: 'c20_t1r1_c3',
          statement: 'The 1977 survey on Rakiura cost the New Zealand government more money than all sixty Fiordland expeditions combined.',
          verdict: 'NOT GIVEN', evidenceIdx: null,
          stemTerm: 'cost more money than all sixty expeditions combined',
          passageTerm: '全文未提及任何探险经费金额或成本比较',
          explanation: '剑20 T1R1 精析：句 4 与句 5 只记载发现数量与雌性确认，全文从未涉及财政花费比较 → NOT GIVEN。',
          analysis: {
            locate: '扫描 1977 / Rakiura 在句 [5]，全文无 cost / money / budget 信息。',
            paraphrase: '经费比较无中生有。',
            trap: '【排雷】切忌脑补“大岛搜索肯定更花钱”，原文没提费用直接判 NOT GIVEN。'
          }
        }
      ]
    },
    {
      id: 'c19_t1r1', sourceTag: '剑19 T1·R1 · 精讲', bookNum: 19, isLatest: true,
      topic: '网球拍演进史 · 剑19无水印精讲', title: 'How Tennis Rackets Have Changed', band: 6.5,
      sentences: [
        { idx: 1, text: 'In 1874, British army officer Major Walter Wingfield patented a portable lawn-tennis kit whose wooden rackets were shaped very much like real-tennis bats.' },
        { idx: 2, text: 'By the 1920s, laminated ash frames strengthened with beechwood became standard, allowing manufacturers to string rackets far tighter without warping the head.' },
        { idx: 3, text: 'In the late 1960s, metal frames made from steel and aluminium offered greater power, yet many traditionalists initially complained that they lacked the precise touch of wood.' },
        { idx: 4, text: 'The decisive breakthrough arrived in the 1980s when graphite composites combined featherweight manoeuvrability with oversized heads that enlarged the sweet spot dramatically.' },
        { idx: 5, text: 'Modern professional players still rely heavily on specialist stringers who adjust tension by fractions of a kilogram to match clay, grass or hard-court conditions.' }
      ],
      claims: [
        {
          id: 'c19_t1r1_c1',
          statement: 'When metal tennis rackets first appeared in the late 1960s, every player immediately preferred their feel over wooden frames.',
          verdict: 'FALSE', evidenceIdx: 3,
          stemTerm: 'every player immediately preferred their feel over wooden frames',
          passageTerm: 'many traditionalists initially complained that they lacked the precise touch of wood',
          explanation: '剑19 T1R1 无水印精讲：句 3 明确写出许多传统派最初抱怨金属拍缺乏木拍的细腻手感（lacked precise touch），与 every player preferred 冲突 → FALSE。',
          analysis: {
            locate: '【剑19精讲定位】定位词 late 1960s / metal frames。证据句 [3]。',
            paraphrase: 'feel ↔ precise touch；反义冲突：every player preferred ↔ many traditionalists complained。',
            trap: '【剑19无水印精讲点拨】题干出现 every / all 等全称限定词时，先去原文找 yet / many complained 等反例即可秒判 FALSE。'
          }
        },
        {
          id: 'c19_t1r1_c2',
          statement: 'Graphite composite rackets in the 1980s allowed bigger racket heads while remaining very light to handle.',
          verdict: 'TRUE', evidenceIdx: 4,
          stemTerm: 'bigger racket heads while remaining very light to handle',
          passageTerm: 'combined featherweight manoeuvrability with oversized heads',
          explanation: '剑19 T1R1 无水印精讲：句 4 中 featherweight manoeuvrability = very light to handle，oversized heads = bigger racket heads → TRUE。',
          analysis: {
            locate: '【剑19精讲定位】定位词 1980s / graphite。证据句 [4]。',
            paraphrase: 'very light to handle ↔ featherweight manoeuvrability；bigger heads ↔ oversized heads。',
            trap: '【剑19精讲点拨】积累材料类核心替换：featherweight = very light，oversized = bigger/larger。'
          }
        },
        {
          id: 'c19_t1r1_c3',
          statement: 'Specialist stringers today earn higher annual salaries than professional tennis coaches.',
          verdict: 'NOT GIVEN', evidenceIdx: null,
          stemTerm: 'earn higher annual salaries than coaches',
          passageTerm: '句 5 仅提及穿线师按场地微调磅数，未提薪资比较',
          explanation: '剑19 T1R1 无水印精讲：句 5 只说职业选手依赖穿线师微调磅数，未比较其与教练的收入 → NOT GIVEN。',
          analysis: {
            locate: '【剑19精讲定位】specialist stringers 见句 [5]，全文无 salary / earn / coach 对比。',
            paraphrase: '无薪资对比信息。',
            trap: '【剑19精讲点拨】原文真实存在核心名词（specialist stringers），但后半句比较关系纯属杜撰，是典型 NOT GIVEN。'
          }
        }
      ]
    }
  ];

  /* ==================== Latest Cambridge 19–21 Paraphrase Shield Decks ==================== */
  const LATEST_SYNONYMS = [
    {
      id: 'syn_c21_01', sourceTag: '剑21 高频替换', bookNum: 21, isLatest: true,
      topic: '剑21 听阅高频同义替换（一）', band: 6.5,
      pairs: [
        { stem: 'maximum number', match: 'no more than', note: '人数/数量上限' },
        { stem: 'travel expenses', match: 'transport costs', note: '交通差旅费' },
        { stem: 'get permission', match: 'get approval', note: '获得许可批准' },
        { stem: 'very shy', match: 'could hardly speak', note: '羞怯/紧张难言' }
      ],
      analysis: {
        locate: '【剑21真题溯源】四组替换均摘自剑21 Test 1 听力 Part 1 & Part 2 原声真题。',
        paraphrase: '名词短语转述（travel expenses ↔ transport costs）与行为描写替换情感（very shy ↔ could hardly speak）是剑21最高频考点。',
        trap: '【破阵心法】遇到情感形容词题干（shy/anxious/relieved），听力中往往不出现原形容词，而是说具体反应！'
      }
    },
    {
      id: 'syn_c20_01', sourceTag: '剑20 高频替换', bookNum: 20, isLatest: true,
      topic: '剑20 听阅生态与城市高频替换', band: 6.5,
      pairs: [
        { stem: 'be confined to', match: 'be restricted to', note: '局限于某地' },
        { stem: 'riverside factories', match: 'factories built beside the river', note: '河畔工厂' },
        { stem: 'parcel delivery', match: 'taking parcels to destination', note: '包裹派送' },
        { stem: 'transfer birds', match: 'relocate the population', note: '迁移种群' }
      ],
      analysis: {
        locate: '【剑20真题溯源】综合剑20 Test 1 听力 Part 4（城市河流）与阅读 Passage 1（新西兰鸮鹦鹉）。',
        paraphrase: '形容词前置（riverside）在录音中常拆成后置介词短语（built beside the river）；动词 relocate 对应 transfer/move。',
        trap: '【破阵心法】Part 4 与 Reading Passage 1 极爱做“合成定语 ↔ 后置短语”的句式变换。'
      }
    },
    {
      id: 'syn_c19_01', sourceTag: '剑19 精讲精选', bookNum: 19, isLatest: true,
      topic: '剑19 无水印精讲核心替换链', band: 6.5,
      pairs: [
        { stem: 'very light to handle', match: 'featherweight manoeuvrability', note: '轻盈好操控' },
        { stem: 'bigger racket heads', match: 'oversized heads', note: '更大拍面' },
        { stem: 'no charge for', match: 'free of cost for', note: '免收费用' },
        { stem: 'precise feel', match: 'precise touch', note: '细腻手感' }
      ],
      analysis: {
        locate: '【剑19精讲溯源】提取自剑19 Test 1 听力 Part 1（郊野公园）与阅读 Passage 1（网球拍演进）。',
        paraphrase: '口语化短语（very light / bigger）在学术阅读中常升级为复合精准词（featherweight / oversized）。',
        trap: '【破阵心法】背替换不要孤立背单词，要按“简单题干词 ↔ 学术原文词”成对记忆。'
      }
    }
  ];

  /* ==================== Latest Cambridge 20–21 Reading List of Headings ==================== */
  const LATEST_HEADINGS = [
    {
      id: 'hd_c20_01', sourceTag: '剑20 T1·R2', bookNum: 20, isLatest: true,
      topic: '剑20真题主旨 · 英国榆树复兴 (Reintroducing elms)', band: 6.5,
      paragraph: 'When Dutch elm disease swept across Britain in the 1970s, more than twenty-five million mature trees perished within a single decade, stripping hedgerows of shade and depriving specialised insects such as the white-letter hairstreak butterfly of their sole larval host. Today, forestry geneticists are cross-breeding surviving native elms with disease-resistant Asian varieties to restore resilient woodland corridors.',
      options: [
        'How timber prices surged across Europe during the 1970s',
        'Ecological devastation caused by elm blight and modern breeding efforts to restore the species',
        'Why Asian butterflies failed to adapt to British hedgerows',
        'Government regulations banning the import of ornamental trees'
      ],
      correctIndex: 1,
      anchorQuote: 'twenty-five million mature trees perished ... depriving specialised insects ... cross-breeding ... disease-resistant varieties to restore',
      explanation: '剑20 T1R2 精析：前半段讲 1970 年代榆树枯萎病带来的生态重创（树木与专性蝴蝶受损），后半段讲遗传学家杂交抗病品种以恢复林带 → 选 B。',
      paraphrase: { stem: 'breeding efforts to restore', match: 'cross-breeding ... with disease-resistant varieties to restore' },
      analysis: {
        locate: '段落分两层：When... perished（生态浩劫）+ Today, geneticists are cross-breeding（现代育种恢复）。',
        paraphrase: 'ecological devastation ↔ 25M trees perished + depriving insects；breeding efforts ↔ cross-breeding。',
        trap: '【主旨排除法】A/D 全文未提，C 偷换主语（原文是英国蝴蝶失去寄主，而非亚洲蝴蝶）。'
      }
    },
    {
      id: 'hd_c21_01', sourceTag: '剑21 T1·P4', bookNum: 21, isLatest: true,
      topic: '剑21真题主旨 · 替代天然橡胶来源', band: 6.5,
      paragraph: 'Because almost ninety percent of the world’s natural rubber still comes from genetically uniform tropical plantations in Southeast Asia, a single leaf blight could cripple global tyre and medical-glove supplies overnight. In response, European and American researchers have turned to hardy temperate crops such as the Russian dandelion and desert guayule shrub, both of which produce hypoallergenic latex without clearing rainforests.',
      options: [
        'Supply-chain vulnerability of tropical rubber and the search for alternative crops',
        'Why medical gloves are more expensive to manufacture than car tyres',
        'Historical migration of plantation workers in Southeast Asia',
        'A comparison of synthetic plastic recycling rates in Europe and America'
      ],
      correctIndex: 0,
      anchorQuote: 'almost ninety percent ... genetically uniform ... could cripple global supplies ... In response, researchers have turned to hardy temperate crops',
      explanation: '剑21 T1P4 精析：先指出热带单一橡胶种植的供应链脆弱性（could cripple supplies），再以 In response 引出替代作物（蒲公英与银胶菊）→ 选 A。',
      paraphrase: { stem: 'supply-chain vulnerability', match: 'genetically uniform ... could cripple global supplies overnight' },
      analysis: {
        locate: '逻辑连接词 Because（风险原因）→ In response（科研应对方案）。',
        paraphrase: 'search for alternative crops ↔ turned to hardy temperate crops；vulnerability ↔ could cripple supplies。',
        trap: '【主旨黄金结构】“问题/风险 + In response 解决方案”在雅思 Heading 题中最常对应 “X problem and efforts/search for solutions”。'
      }
    }
  ];

  // Prepend latest C19-C21 authentic items so they appear first!
  Data.DICTATION_BANK = LATEST_DICTATION.concat(Data.DICTATION_BANK || []);
  Data.DISTRACTOR_BANK = LATEST_DISTRACTORS.concat(Data.DISTRACTOR_BANK || []);
  Data.TFNG_BANK = LATEST_TFNG.concat(Data.TFNG_BANK || []);
  Data.SYNONYM_BANK = LATEST_SYNONYMS.concat(Data.SYNONYM_BANK || []);
  Data.HEADING_BANK = LATEST_HEADINGS.concat(Data.HEADING_BANK || []);
})(window);
