(function (global) {
  'use strict';

  const Data = global.SpireData;
  if (!Data) return;

  /* ==================== 1. Expand HEADING_BANK from 6 -> 14 Academic Passages ==================== */
  const EXPANDED_HEADINGS = [
    {
      id: 'hd_05', sourceTag: '剑19风 · 主旨', bookNum: 19, isLatest: true,
      topic: '段落主旨 · 古代盐道贸易', band: 6.5,
      paragraph: 'Long before refrigeration existed, salt was the sole reliable means of preserving meat and fish across winter months. Because inland communities lacked coastal evaporation pans, trans-Saharan caravans and Alpine mule trains hauled salt slabs hundreds of kilometres, turning modest salt springs into heavily fortified toll towns whose revenues funded early royal treasuries.',
      options: [
        'How modern refrigeration lowered global salt consumption',
        'Why salt scarcity drove long-distance trade routes and state wealth',
        'Geological processes that created underground salt mines in the Alps',
        'Conflicts between coastal fishermen and inland farmers over taxes'
      ],
      correctIndex: 1,
      anchorQuote: 'sole reliable means of preserving ... hauled salt slabs hundreds of kilometres ... revenues funded early royal treasuries',
      explanation: '整段以因果链展开：保存食物刚需 + 内陆稀缺 → 催生长途盐道贸易与收税重镇 → 支撑王室财政，选 B。',
      paraphrase: { stem: 'drove long-distance trade routes and state wealth', match: 'caravans ... hauled salt slabs hundreds of kilometres ... revenues funded early royal treasuries' },
      analysis: {
        locate: '逻辑主线：Because inland communities lacked... → caravans hauled... → revenues funded early royal treasuries。',
        paraphrase: 'state wealth ↔ royal treasuries；long-distance trade routes ↔ trans-Saharan caravans and Alpine mule trains。',
        trap: '【主旨排除法】A 曲解时间（原文说 refrigeration 之前）；C 地质成因未提；D 渔农冲突无中生有。'
      }
    },
    {
      id: 'hd_06', sourceTag: '剑20风 · 主旨', bookNum: 20, isLatest: true,
      topic: '段落主旨 · 海洋微塑料迁移', band: 7.0,
      paragraph: 'Scientists once assumed buoyant plastic fragments stayed trapped inside mid-ocean gyres near the surface. Deep-sea sediment cores collected four kilometres down, however, contain dense layers of microfibres carried downward by sinking plankton waste and bottom-hugging thermohaline currents, concentrating debris inside fragile cold-water coral canyons.',
      options: [
        'Unexpected pathways transporting surface plastics into deep-sea habitats',
        'How plankton populations benefit from warmer ocean currents',
        'International treaties restricting synthetic fibres in fishing nets',
        'A method for filtering floating debris from mid-ocean gyres'
      ],
      correctIndex: 0,
      anchorQuote: 'once assumed ... stayed near the surface ... however, carried downward by sinking plankton waste ... deep-sea',
      explanation: 'once assumed... however 反转旧认知，揭示微塑料借助浮游生物沉降与底流被运往深海珊瑚峡谷的新路径 → 选 A。',
      paraphrase: { stem: 'unexpected pathways transporting ... into deep-sea habitats', match: 'once assumed ... however ... carried downward ... into fragile cold-water coral canyons' },
      analysis: {
        locate: '转折结构：once assumed（表层滞留）→ however（深海沉积岩芯发现）→ carried downward by（迁移通道）。',
        paraphrase: 'unexpected ↔ once assumed ... however；deep-sea habitats ↔ fragile cold-water coral canyons。',
        trap: '【主旨排雷】见到 once assumed ... however 必先找含 revised view / unexpected / contrary 等语义的标题。'
      }
    },
    {
      id: 'hd_07', sourceTag: '剑21风 · 主旨', bookNum: 21, isLatest: true,
      topic: '段落主旨 · 建筑被动制冷', band: 6.5,
      paragraph: 'Centuries before electric air-conditioning, architects in arid Persian cities built tall windcatchers called badgirs atop mud-brick houses. These hollow towers intercept cooler breezes high above dusty streets and funnel them across subterranean water channels, dropping indoor room temperatures by more than ten degrees without burning a single watt of power.',
      options: [
        'Why mud-brick housing requires constant structural repair',
        'Traditional architectural design achieving zero-energy indoor cooling',
        'The high electricity costs of air-conditioning in modern desert cities',
        'How underground water channels were polluted by urban dust'
      ],
      correctIndex: 1,
      anchorQuote: 'Centuries before ... tall windcatchers ... funnel them across subterranean water channels, dropping indoor temperatures ... without burning power',
      explanation: '全段围绕传统波斯捕风塔结合地下水道实现零能耗降温的工作原理展开 → 选 B。',
      paraphrase: { stem: 'zero-energy indoor cooling', match: 'dropping indoor room temperatures ... without burning a single watt of power' },
      analysis: {
        locate: '核心机制：windcatchers（捕风塔）+ subterranean water channels（地下水道）→ 降温 10℃+ 且零耗电。',
        paraphrase: 'traditional architectural design ↔ centuries before ... architects built；zero-energy ↔ without burning a single watt。',
        trap: '【排雷】A/C/D 均拿文中个别单词（mud-brick / air-conditioning / dust）拼凑干扰项，偏离“降温设计”中心。'
      }
    },
    {
      id: 'hd_08', sourceTag: '学术精编 · 主旨', bookNum: 18,
      topic: '段落主旨 · 濒危语言记录', band: 6.5,
      paragraph: 'When a minority language loses its last fluent elders, linguists warn that society forfeits far more than grammar rules or vocabulary lists. Embedded within indigenous plant names and seasonal proverbs are centuries of local ecological observations—such as which wild tubers survive drought or when migratory fish return—that conventional Western science has never catalogued.',
      options: [
        'Classroom techniques for teaching children two languages simultaneously',
        'Why Western botanists rejected indigenous farming methods',
        'The loss of irreplaceable environmental knowledge when languages disappear',
        'Government grants supporting bilingual radio broadcasting'
      ],
      correctIndex: 2,
      anchorQuote: 'forfeits far more than grammar ... Embedded within indigenous plant names ... centuries of local ecological observations',
      explanation: '段落先用 far more than 拔高立意，核心指出少数族裔语言消亡会导致难以替代的本土生态知识一同流失 → 选 C。',
      paraphrase: { stem: 'irreplaceable environmental knowledge', match: 'centuries of local ecological observations ... never catalogued' },
      analysis: {
        locate: '主题句在首尾呼应：forfeits far more than grammar → centuries of local ecological observations。',
        paraphrase: 'when languages disappear ↔ loses its last fluent elders；environmental knowledge ↔ ecological observations。',
        trap: '【主旨结构】“A loses far more than X; embedded within A is Y”句式，主旨永远落在 Y（深层生态知识）。'
      }
    },
    {
      id: 'hd_09', sourceTag: '学术精编 · 主旨', bookNum: 18,
      topic: '段落主旨 · 图书馆静音误区', band: 6.0,
      paragraph: 'For generations, public libraries enforced hushed silence under the assumption that absolute quiet maximises concentration. Yet observational studies of contemporary university campuses reveal that many students now abandon silent reading halls for lively cafés, preferring modest ambient chatter and flexible group tables where peer discussion sparks deeper problem-solving.',
      options: [
        'Changing study preferences that challenge traditional quiet-library norms',
        'Why café owners discourage students from staying for several hours',
        'Architects’ guidelines for soundproofing university lecture theatres',
        'Statistical evidence that background music harms exam scores'
      ],
      correctIndex: 0,
      anchorQuote: 'For generations ... enforced hushed silence ... Yet studies reveal many students abandon silent halls for lively cafés',
      explanation: 'For generations ... Yet 形成新旧对比，说明当代学生偏爱轻度环境音与协作空间，挑战了传统静音图书馆规范 → 选 A。',
      paraphrase: { stem: 'challenge traditional quiet-library norms', match: 'abandon silent reading halls for lively cafés' },
      analysis: {
        locate: '转折词 Yet 引出新现象：abandon silent reading halls + preferring ambient chatter and group tables。',
        paraphrase: 'changing study preferences ↔ contemporary students now prefer...；norms ↔ enforced for generations。',
        trap: '【排雷】注意 B/C/D 均为无中生有的延伸联想，Heading 题严禁选段落未提及的推论。'
      }
    },
    {
      id: 'hd_10', sourceTag: '学术精编 · 主旨', bookNum: 17,
      topic: '段落主旨 · 航运风帆复兴', band: 6.5,
      paragraph: 'Container ships burn heavy bunker oil that accounts for nearly three percent of global carbon emissions, and battery packs remain far too bulky for transoceanic crossings. Consequently, maritime engineers are retrofitting modern freighters with towering, computer-steered rigid sails and spinning Flettner rotors that harness crosswinds to trim fuel consumption by up to twenty percent.',
      options: [
        'Why international container shipping volumes fell over the past decade',
        'Wind-assisted propulsion technologies reducing fuel use on modern cargo ships',
        'Safety hazards posed by tall masts when entering shallow harbours',
        'A history of nineteenth-century wooden clipper ships'
      ],
      correctIndex: 1,
      anchorQuote: 'Consequently, maritime engineers are retrofitting modern freighters with ... rigid sails and spinning rotors ... trim fuel consumption',
      explanation: '首句交待减排难点（电池过重），Consequently 引出核心方案：为现代货轮加装智能硬帆与旋筒风帆以降低油耗 → 选 B。',
      paraphrase: { stem: 'reducing fuel use on modern cargo ships', match: 'retrofitting modern freighters ... to trim fuel consumption' },
      analysis: {
        locate: '因果词 Consequently 后是段落真正核心：wind-assisted sails & rotors + trim fuel consumption。',
        paraphrase: 'modern cargo ships ↔ modern freighters；reducing fuel use ↔ trim fuel consumption。',
        trap: '【排雷】勿把首句背景（carbon emissions / batteries）错当主旨，Consequently 后的解决方案才是核心。'
      }
    },
    {
      id: 'hd_11', sourceTag: '学术精编 · 主旨', bookNum: 17,
      topic: '段落主旨 · 睡眠与记忆巩固', band: 7.0,
      paragraph: 'Far from being an idle shutdown period, slow-wave sleep acts as an active night shift for the human hippocampus. During deep slumber, newly encoded daytime events are replayed at accelerated speeds and gradually transferred to the neocortex for long-term storage, while weak synaptic connections are pruned back to make room for fresh learning the next morning.',
      options: [
        'How caffeine alters dream vividness during rapid-eye-movement sleep',
        'The brain’s overnight sorting and consolidation of newly acquired memories',
        'Medical treatments for chronic insomnia in older adults',
        'Why infants require more total sleep hours than adolescents'
      ],
      correctIndex: 1,
      anchorQuote: 'active night shift ... newly encoded daytime events are replayed ... transferred for long-term storage ... pruned back',
      explanation: '全段描述慢波睡眠期间海马体如何回放、转存新记忆并修剪冗余突触，即大脑夜间整理巩固记忆的过程 → 选 B。',
      paraphrase: { stem: 'overnight sorting and consolidation of newly acquired memories', match: 'night shift ... newly encoded daytime events transferred for long-term storage, while weak connections are pruned' },
      analysis: {
        locate: '主旨句在首句：Far from being idle, slow-wave sleep acts as an active night shift；后文细化 replay / transfer / prune。',
        paraphrase: 'newly acquired memories ↔ newly encoded daytime events；sorting ↔ pruned back + transferred。',
        trap: '【排雷】其余三项（caffeine / insomnia / infants）在段落中完全未出现，直接快速排除。'
      }
    },
    {
      id: 'hd_12', sourceTag: '剑19风 · 主旨', bookNum: 19, isLatest: true,
      topic: '段落主旨 · 城市蜂道生态廊道', band: 6.5,
      paragraph: 'Paved avenues and manicured turf lawns often form hostile deserts for wild pollinators seeking nectar across metropolitan areas. To bridge these fragmented habitats, several European municipalities now plant continuous strips of native wildflowers along bus-stop roofs, railway embankments and roundabouts, creating "bee highways" that let insects forage safely from park to park.',
      options: [
        'Why honeybee hives should be banned from residential balconies',
        'Creating connected wildflower corridors to help urban pollinators move across cities',
        'The rising cost of maintaining municipal railway embankments',
        'How pesticide drift from rural farms damages city parks'
      ],
      correctIndex: 1,
      anchorQuote: 'To bridge these fragmented habitats ... plant continuous strips of native wildflowers ... creating "bee highways" ... forage safely',
      explanation: '首句提出城市生境碎片化问题，To bridge... 引出市政通过公交站顶与路基种植野花带打造“蜂道”廊道的举措 → 选 B。',
      paraphrase: { stem: 'connected wildflower corridors', match: 'continuous strips of native wildflowers ... "bee highways"' },
      analysis: {
        locate: '目的状语 To bridge these fragmented habitats 清晰标示段落主旨——打造连通野花生态廊道。',
        paraphrase: 'corridors ↔ continuous strips / highways；move across cities ↔ forage from park to park。',
        trap: '【排雷】C 选项抓了细节词 railway embankments 却硬造 rising cost，属于典型“细节拼凑陷阱”。'
      }
    }
  ];

  /* ==================== 2. New 7th Spire Trial: SUMMARY_BANK (4 Summary Completion + 4 Paragraph Info Matching) ==================== */
  const SUMMARY_BANK = [
    {
      id: 'sum_01', sourceTag: '剑21风 · 摘要词库', bookNum: 21, isLatest: true,
      subtype: 'summary_fill', inputMode: 'wordbank',
      topic: '摘要填空（词库选词）· 海带碳汇农场', title: 'Offshore Kelp Farming and Carbon Capture', band: 6.5,
      paragraphs: [
        { label: 'A', text: 'Giant kelp forests grow up to half a metre per day without requiring fresh water, arable land or synthetic fertiliser, absorbing dissolved carbon dioxide directly from seawater as they expand.' },
        { label: 'B', text: 'Unlike terrestrial trees that burn in wildfires, harvested seaweed can be converted into biodegradable packaging or livestock feed supplements that cut methane emissions from cattle by over sixty percent.' },
        { label: 'C', text: 'However, marine biogeochemists caution that sinking raw kelp into the deep ocean to lock away carbon permanently remains unproven, since bottom-dwelling microbes may rapidly decompose the fronds and release carbon back into rising currents.' }
      ],
      tasks: [
        {
          id: 'sum_01_t1',
          prompt: '从词库中选出最契合摘要语义的词项填入空格：',
          summaryBefore: 'Because giant kelp thrives rapidly in seawater without land or artificial inputs, farmers can process harvested blades into eco-friendly wrapping or cattle feed additives that sharply curb ',
          summaryAfter: ' output.',
          wordBank: ['methane', 'freshwater', 'fertiliser', 'packaging', 'microbes', 'wildfires'],
          displayAnswer: 'methane',
          evidencePara: 'B',
          stemTerm: 'cattle feed additives that sharply curb ___ output',
          passageTerm: 'livestock feed supplements that cut methane emissions from cattle',
          explanation: '定位至 B 段：livestock feed supplements = cattle feed additives，cut = sharply curb，emissions = output → 选 methane。',
          analysis: {
            locate: '定位词：cattle feed / curb output → B 段 "livestock feed supplements that cut methane emissions from cattle"。',
            paraphrase: 'livestock ↔ cattle；supplements ↔ additives；cut ... emissions ↔ sharply curb ... output。',
            trap: '【词库排雷】packaging 与 wildfires 都在 B 段出现，但与“减少排放（curb ___ output）”搭配的只能是温室气体 methane。'
          }
        },
        {
          id: 'sum_01_t2',
          prompt: '继续完成摘要第二空（词库选词）：',
          summaryBefore: 'Still, researchers warn that deliberate deep-sea carbon storage is uncertain because seafloor ',
          summaryAfter: ' might break down the sunk kelp and return carbon to circulating water.',
          wordBank: ['methane', 'currents', 'microbes', 'packaging', 'cattle', 'fertiliser'],
          displayAnswer: 'microbes',
          evidencePara: 'C',
          stemTerm: 'seafloor ___ might break down the sunk kelp',
          passageTerm: 'bottom-dwelling microbes may rapidly decompose the fronds',
          explanation: '定位至 C 段：bottom-dwelling = seafloor，decompose = break down → 主语为 microbes。',
          analysis: {
            locate: '定位词：deep-sea / break down → C 段 "bottom-dwelling microbes may rapidly decompose the fronds"。',
            paraphrase: 'bottom-dwelling ↔ seafloor；decompose ↔ break down；fronds ↔ kelp。',
            trap: '【词性锁定】空后接情态动词 might break down，空格必为动作发出者（复数生物名词 microbes），排掉 currents。'
          }
        }
      ]
    },
    {
      id: 'sum_02', sourceTag: '剑20风 · 原文填空', bookNum: 20, isLatest: true,
      subtype: 'summary_fill', inputMode: 'text',
      topic: '摘要填空（原文原词）· 罗马混凝土之谜', title: 'Why Ancient Roman Marine Concrete Endures', band: 6.5,
      paragraphs: [
        { label: 'A', text: 'Modern Portland cement breakwaters typically crumble within fifty years of saltwater exposure, yet Roman harbour piers built two millennia ago have actually grown stronger beneath crashing Mediterranean waves.' },
        { label: 'B', text: 'Microscopic imaging recently revealed that Roman builders mixed volcanic ash with quicklime at high temperatures, leaving tiny white lime clasts scattered throughout the mortar.' },
        { label: 'C', text: 'Whenever hairline cracks form, infiltrating seawater dissolves these embedded lime pockets, recrystallising fresh mineral bridges that automatically seal the fractures before corrosion can spread.' }
      ],
      tasks: [
        {
          id: 'sum_02_t1',
          prompt: '从原文摘取【ONE WORD ONLY】填入摘要空格（注意单复数与原词拼写）：',
          summaryBefore: 'While modern sea barriers deteriorate within decades, Roman piers gained durability because artisans blended quicklime with volcanic ',
          summaryAfter: ' under intense heat.',
          answers: ['ash'], displayAnswer: 'ash', wordLimit: 'ONE WORD ONLY',
          evidencePara: 'B',
          stemTerm: 'blended quicklime with volcanic ___ under intense heat',
          passageTerm: 'mixed volcanic ash with quicklime at high temperatures',
          explanation: '定位至 B 段：mixed = blended，at high temperatures = under intense heat，空前 volcanic 锚定原文原词 ash。',
          analysis: {
            locate: '定位词：quicklime / volcanic / heat → B 段 "mixed volcanic ash with quicklime at high temperatures"。',
            paraphrase: 'blended ↔ mixed；under intense heat ↔ at high temperatures；artisans ↔ builders。',
            trap: '【字数铁律】题目要求 ONE WORD ONLY 且空前已有 volcanic，只需填 ash，切勿重复写成 volcanic ash！'
          }
        },
        {
          id: 'sum_02_t2',
          prompt: '继续从原文摘取【ONE WORD ONLY】完成第二空：',
          summaryBefore: 'When tiny fissures appear, incoming seawater dissolves trapped lime clasts to grow new mineral bridges that self-heal the ',
          summaryAfter: '.',
          answers: ['fractures', 'cracks'], displayAnswer: 'fractures', wordLimit: 'ONE WORD ONLY',
          evidencePara: 'C',
          stemTerm: 'self-heal the ___',
          passageTerm: 'automatically seal the fractures',
          explanation: '定位至 C 段：tiny fissures = hairline cracks，self-heal = automatically seal，原词填复数 fractures（填 cracks 亦予容错）。',
          analysis: {
            locate: '定位词：mineral bridges / self-heal → C 段 "recrystallising fresh mineral bridges that automatically seal the fractures"。',
            paraphrase: 'tiny fissures ↔ hairline cracks；self-heal ↔ automatically seal。',
            trap: '【复数核验】原文 the fractures 为复数形式，摘抄原文原词时务必保留末尾 -s。'
          }
        }
      ]
    },
    {
      id: 'sum_03', sourceTag: '剑19风 · 摘要词库', bookNum: 19, isLatest: true,
      subtype: 'summary_fill', inputMode: 'wordbank',
      topic: '摘要填空（词库选词）· 候鸟地磁导航', title: 'How Migratory Songbirds Sense Earth’s Magnetic Field', band: 7.0,
      paragraphs: [
        { label: 'A', text: 'Every autumn, nocturnal songbirds such as European robins fly thousands of kilometres from northern forests to Mediterranean wintering grounds, navigating accurately even under dense overcast skies that hide the stars.' },
        { label: 'B', text: 'Biophysicists discovered a light-sensitive protein called cryptochrome inside the birds’ retinas; blue twilight triggers pairs of entangled electrons whose spin tilts according to Earth’s magnetic inclination.' },
        { label: 'C', text: 'Crucially, this biological compass does not point simply north or south like a sailor’s needle—instead it measures the angle between magnetic field lines and the horizon, distinguishing poleward from equatorward directions.' }
      ],
      tasks: [
        {
          id: 'sum_03_t1',
          prompt: '从词库选词填入摘要第一空：',
          summaryBefore: 'Even when cloud cover obscures starlight, robins maintain accurate night-time orientation using a specialised protein located in their ',
          summaryAfter: ' that reacts to blue twilight.',
          wordBank: ['retinas', 'feathers', 'horizon', 'stars', 'forests', 'beaks'],
          displayAnswer: 'retinas',
          evidencePara: 'B',
          stemTerm: 'specialised protein located in their ___',
          passageTerm: 'light-sensitive protein called cryptochrome inside the birds’ retinas',
          explanation: '定位至 B 段：located in = inside，blue twilight 锚定该句，答案 retinas（视网膜）。',
          analysis: {
            locate: '定位词：protein / blue twilight → B 段 "a light-sensitive protein called cryptochrome inside the birds’ retinas"。',
            paraphrase: 'obscures starlight ↔ hide the stars；located in ↔ inside。',
            trap: '【常识干扰排雷】很多考生凭旧科普误选 beaks（鸟喙），但原文明确指出光敏蛋白位于 retinas（视网膜）！'
          }
        },
        {
          id: 'sum_03_t2',
          prompt: '从词库选词填入摘要第二空：',
          summaryBefore: 'Rather than functioning like a standard polarity needle, the avian compass detects the ',
          summaryAfter: ' formed between magnetic field lines and the Earth’s surface.',
          wordBank: ['temperature', 'angle', 'distance', 'altitude', 'speed', 'horizon'],
          displayAnswer: 'angle',
          evidencePara: 'C',
          stemTerm: 'detects the ___ formed between magnetic field lines and the Earth’s surface',
          passageTerm: 'measures the angle between magnetic field lines and the horizon',
          explanation: '定位至 C 段：detects = measures，Earth’s surface = horizon，精准填入 angle（夹角/倾角）。',
          analysis: {
            locate: '定位词：needle / magnetic field lines → C 段 "measures the angle between magnetic field lines and the horizon"。',
            paraphrase: 'rather than ↔ does not ... instead；detects ↔ measures。',
            trap: '【结构排雷】horizon 在原文中已作为介词 between... and 的宾语，空格要填的是被测量的物理量 angle。'
          }
        }
      ]
    },
    {
      id: 'sum_04', sourceTag: '学术精编 · 原文填空', bookNum: 18,
      subtype: 'summary_fill', inputMode: 'text',
      topic: '摘要填空（原文原词）· 城市降温涂料', title: 'Ultra-White Paint for Passive Urban Cooling', band: 6.5,
      paragraphs: [
        { label: 'A', text: 'Dark asphalt roads and tar rooftops trap solar radiation throughout the afternoon, pushing dense metropolitan neighbourhoods up to five degrees warmer than surrounding farmland—a phenomenon known as the urban heat island effect.' },
        { label: 'B', text: 'Materials scientists recently formulated an acrylic coating packed with barium sulphate nanoparticles of varying sizes that reflects over ninety-eight percent of incoming sunlight back into space.' },
        { label: 'C', text: 'Because the paint also radiates infrared heat straight through Earth’s atmosphere, test rooftops remained cooler than the surrounding ambient air even at midday, cutting building cooling demand dramatically.' }
      ],
      tasks: [
        {
          id: 'sum_04_t1',
          prompt: '从原文摘取【ONE WORD ONLY】完成摘要第一空：',
          summaryBefore: 'Dark rooftops worsen the urban heat island effect, so engineers developed a nanoparticle-rich coating capable of bouncing back more than 98% of incoming ',
          summaryAfter: '.',
          answers: ['sunlight'], displayAnswer: 'sunlight', wordLimit: 'ONE WORD ONLY',
          evidencePara: 'B',
          stemTerm: 'bouncing back more than 98% of incoming ___',
          passageTerm: 'reflects over ninety-eight percent of incoming sunlight',
          explanation: '定位至 B 段：more than 98% = over ninety-eight percent，bouncing back = reflects → 填原文原词 sunlight。',
          analysis: {
            locate: '定位词：98% / incoming → B 段 "reflects over ninety-eight percent of incoming sunlight"。',
            paraphrase: 'bouncing back ↔ reflects；more than 98% ↔ over ninety-eight percent。',
            trap: '【数字锚点】遇到百分比（98% / ninety-eight percent）先做数字扫读定位，三秒直达答案词 sunlight。'
          }
        },
        {
          id: 'sum_04_t2',
          prompt: '从原文摘取【ONE WORD ONLY】完成第二空：',
          summaryBefore: 'By simultaneously emitting infrared energy through the ',
          summaryAfter: ', coated roofs stayed below surrounding air temperature even at noon.',
          answers: ['atmosphere'], displayAnswer: 'atmosphere', wordLimit: 'ONE WORD ONLY',
          evidencePara: 'C',
          stemTerm: 'emitting infrared energy through the ___',
          passageTerm: 'radiates infrared heat straight through Earth’s atmosphere',
          explanation: '定位至 C 段：emitting = radiates，infrared energy = infrared heat，at noon = at midday → 填 atmosphere。',
          analysis: {
            locate: '定位词：infrared / midday(noon) → C 段 "radiates infrared heat straight through Earth’s atmosphere"。',
            paraphrase: 'emitting ↔ radiates；at noon ↔ at midday；below surrounding air temperature ↔ cooler than ambient air。',
            trap: '【拼写检视】注意 atmosphere 中间是 at-mos-phere，勿漏 p 或拼成 atomosphere。'
          }
        }
      ]
    },
    {
      id: 'pm_01', sourceTag: '剑21风 · 段落信息匹配', bookNum: 21, isLatest: true,
      subtype: 'para_match',
      topic: '段落信息匹配 (Which paragraph contains...) · 垂直农场', title: 'Vertical Farming in Dense Cities', band: 6.5,
      paragraphs: [
        { label: 'A', text: 'Stacked hydroponic towers inside former industrial warehouses can harvest leafy greens twelve months a year while using up to ninety-five percent less water than open-field lettuce farms.' },
        { label: 'B', text: 'Despite these water savings, several high-profile start-ups collapsed between 2022 and 2024 when surging electricity bills for LED grow-lights outstripped the modest retail margins of herbs and salad leaves.' },
        { label: 'C', text: 'Agronomists also point out that staple calorie crops such as wheat, rice and maize remain economically unviable indoors because they demand far greater floor area and light intensity than fast-growing basil.' },
        { label: 'D', text: 'A newer wave of operators is therefore co-locating vertical racks beside district heating plants and bakeries, recycling waste heat and carbon dioxide while focusing on high-value pharmaceutical botanicals.' }
      ],
      tasks: [
        {
          id: 'pm_01_t1',
          prompt: 'Which paragraph contains the following information?（哪一段包含下列信息）',
          statement: 'Reasons why several commercial indoor-farming companies went out of business recently.',
          options: ['Paragraph A', 'Paragraph B', 'Paragraph C', 'Paragraph D'],
          correctIndex: 1, displayAnswer: 'Paragraph B',
          evidencePara: 'B',
          stemTerm: 'companies went out of business recently',
          passageTerm: 'several high-profile start-ups collapsed between 2022 and 2024 when surging electricity bills outstripped margins',
          explanation: 'B 段明确指出多家知名初创公司于 2022–2024 年倒闭（collapsed）及电费飙升原因 → 选 Paragraph B。',
          analysis: {
            locate: '扫读倒闭与商业亏损语义 → B 段 "high-profile start-ups collapsed ... surging electricity bills outstripped retail margins"。',
            paraphrase: 'went out of business ↔ collapsed；commercial indoor-farming companies ↔ high-profile start-ups。',
            trap: '【段配排雷】C 段虽说小麦玉米不划算（economically unviable），但并未提到公司倒闭（went out of business），切勿误选 C！'
          }
        },
        {
          id: 'pm_01_t2',
          prompt: 'Which paragraph contains the following information?（哪一段包含下列信息）',
          statement: 'An approach that captures surplus energy from neighbouring facilities to improve viability.',
          options: ['Paragraph A', 'Paragraph B', 'Paragraph C', 'Paragraph D'],
          correctIndex: 3, displayAnswer: 'Paragraph D',
          evidencePara: 'D',
          stemTerm: 'captures surplus energy from neighbouring facilities',
          passageTerm: 'co-locating beside district heating plants and bakeries, recycling waste heat',
          explanation: 'D 段介绍将垂直农场建在供热厂与面包房旁以回收余热（recycling waste heat）的新模式 → 选 Paragraph D。',
          analysis: {
            locate: '定位词：surplus energy / neighbouring facilities → D 段 "co-locating beside district heating plants ... recycling waste heat"。',
            paraphrase: 'surplus energy ↔ waste heat；neighbouring facilities ↔ beside district heating plants and bakeries；captures ↔ recycling。',
            trap: '【段配心法】段落信息匹配题不按顺序出题，且高度依赖抽象概括词（surplus energy）到具体实例（waste heat）的双向映射。'
          }
        }
      ]
    },
    {
      id: 'pm_02', sourceTag: '剑20风 · 段落信息匹配', bookNum: 20, isLatest: true,
      subtype: 'para_match',
      topic: '段落信息匹配 (Which paragraph contains...) · 手写与打字', title: 'Handwriting, Keyboards and Memory Retention', band: 6.5,
      paragraphs: [
        { label: 'A', text: 'Electroencephalogram (EEG) recordings from Norwegian university labs show that forming cursive letters with a stylus activates widespread neural links across motor, visual and memory regions simultaneously.' },
        { label: 'B', text: 'By contrast, pressing uniform keys on a laptop requires repetitive finger taps that bear no geometric resemblance to the shape of each letter, producing noticeably weaker cortical connectivity.' },
        { label: 'C', text: 'Educators nonetheless stress that digital typing remains indispensable for drafting lengthy essays quickly and supporting learners with dysgraphia or fine-motor impairments.' },
        { label: 'D', text: 'Consequently, several Scandinavian school districts have updated their curricula to mandate pencil-and-paper note-taking during early primary years before introducing tablets for upper-grade research projects.' }
      ],
      tasks: [
        {
          id: 'pm_02_t1',
          prompt: 'Which paragraph contains the following information?（哪一段包含下列信息）',
          statement: 'A mention of specific student groups who benefit considerably from using keyboards.',
          options: ['Paragraph A', 'Paragraph B', 'Paragraph C', 'Paragraph D'],
          correctIndex: 2, displayAnswer: 'Paragraph C',
          evidencePara: 'C',
          stemTerm: 'specific student groups who benefit from using keyboards',
          passageTerm: 'supporting learners with dysgraphia or fine-motor impairments',
          explanation: 'C 段指出打字对书写障碍（dysgraphia）或精细动作障碍学生至关重要 → 选 Paragraph C。',
          analysis: {
            locate: '定位词：specific student groups / keyboards → C 段 "supporting learners with dysgraphia or fine-motor impairments"。',
            paraphrase: 'student groups ↔ learners with...；benefit considerably ↔ indispensable / supporting；keyboards ↔ digital typing。',
            trap: '【段配排雷】B 段虽然提到了 laptop 和 keys，但全段讲的是打字的神经劣势而非受益群体，必选 C。'
          }
        },
        {
          id: 'pm_02_t2',
          prompt: 'Which paragraph contains the following information?（哪一段包含下列信息）',
          statement: 'An example of regional policy changes balancing paper handwriting and digital devices.',
          options: ['Paragraph A', 'Paragraph B', 'Paragraph C', 'Paragraph D'],
          correctIndex: 3, displayAnswer: 'Paragraph D',
          evidencePara: 'D',
          stemTerm: 'regional policy changes balancing paper handwriting and digital devices',
          passageTerm: 'several Scandinavian school districts have updated their curricula to mandate pencil-and-paper ... before introducing tablets',
          explanation: 'D 段例举北欧学区修订课程政策：低年级坚持纸笔、高年级再引入平板 → 选 Paragraph D。',
          analysis: {
            locate: '定位词：regional policy / balancing → D 段 "Scandinavian school districts have updated their curricula..."。',
            paraphrase: 'regional policy changes ↔ school districts updated their curricula；digital devices ↔ tablets。',
            trap: '【抽象词映射】题干的 policy changes 对应原文 updated curricula，出现具体地名（Scandinavian）往往提示 example！'
          }
        }
      ]
    },
    {
      id: 'pm_03', sourceTag: '剑19风 · 段落信息匹配', bookNum: 19,
      subtype: 'para_match',
      topic: '段落信息匹配 (Which paragraph contains...) · 沙漠捕雾网', title: 'Harvesting Drinking Water from Coastal Fog', band: 6.5,
      paragraphs: [
        { label: 'A', text: 'Along the hyper-arid Atacama coast of Chile, annual rainfall averages less than two millimetres, yet cool Pacific currents generate thick marine fog banks that roll inland almost every morning.' },
        { label: 'B', text: 'Engineers string fine polypropylene mesh panels perpendicular to the prevailing breeze; microscopic water droplets condense on the threads, merge into heavier drops, and trickle into collection troughs below.' },
        { label: 'C', text: 'Early installations suffered frequent tears during winter gales, forcing designers to develop flexible spring-mounted frames and stainless-steel ribbing that withstand gusts exceeding ninety kilometres per hour.' },
        { label: 'D', text: 'While a single village array cannot supply industrial agriculture, community-managed nets in northern Chile now deliver affordable drinking water and irrigate small aloe vera nurseries.' }
      ],
      tasks: [
        {
          id: 'pm_03_t1',
          prompt: 'Which paragraph contains the following information?（哪一段包含下列信息）',
          statement: 'A structural problem encountered in initial fog-collector designs and its engineering solution.',
          options: ['Paragraph A', 'Paragraph B', 'Paragraph C', 'Paragraph D'],
          correctIndex: 2, displayAnswer: 'Paragraph C',
          evidencePara: 'C',
          stemTerm: 'structural problem in initial designs and its engineering solution',
          passageTerm: 'Early installations suffered frequent tears during winter gales, forcing designers to develop spring-mounted frames',
          explanation: 'C 段写早期装置在冬季大风中频频撕裂，后改用弹簧支架与不锈钢加强筋 → 选 Paragraph C。',
          analysis: {
            locate: '定位词：initial / problem / solution → C 段 "Early installations suffered frequent tears ... forcing designers to develop..."。',
            paraphrase: 'initial designs ↔ early installations；structural problem ↔ frequent tears；solution ↔ spring-mounted frames。',
            trap: '【段配排雷】B 段讲的是集水原理，并未提“早期故障与改良”，看到 initial / early 立刻锁定 C 段。'
          }
        },
        {
          id: 'pm_03_t2',
          prompt: 'Which paragraph contains the following information?（哪一段包含下列信息）',
          statement: 'An explanation of the geographical conditions that produce coastal mist despite scarce rain.',
          options: ['Paragraph A', 'Paragraph B', 'Paragraph C', 'Paragraph D'],
          correctIndex: 0, displayAnswer: 'Paragraph A',
          evidencePara: 'A',
          stemTerm: 'geographical conditions that produce coastal mist despite scarce rain',
          passageTerm: 'rainfall averages less than two millimetres, yet cool Pacific currents generate thick marine fog banks',
          explanation: 'A 段解释了阿塔卡马海岸年降水极少但秘鲁寒流催生浓厚海雾的自然地理成因 → 选 Paragraph A。',
          analysis: {
            locate: '定位词：scarce rain / produce mist → A 段 "less than two millimetres, yet cool Pacific currents generate thick marine fog banks"。',
            paraphrase: 'coastal mist ↔ marine fog banks；scarce rain ↔ rainfall averages less than two millimetres。',
            trap: '【关键词同义】mist ↔ fog 是雅思地理环境类最经典基础替换。'
          }
        }
      ]
    },
    {
      id: 'pm_04', sourceTag: '学术精编 · 段落信息匹配', bookNum: 17,
      subtype: 'para_match',
      topic: '段落信息匹配 (Which paragraph contains...) · 深海热泉生态', title: 'Hydrothermal Vents and Chemosynthesis', band: 7.0,
      paragraphs: [
        { label: 'A', text: 'Until 1977, marine textbooks insisted that all complex ecosystems ultimately depended on sunlight and photosynthesis; the discovery of teeming tube-worm colonies near Galápagos volcanic vents overturned that assumption overnight.' },
        { label: 'B', text: 'Rather than using light, specialised bacteria inside these worms oxidise hydrogen sulphide erupting from superheated seabed cracks, converting dissolved inorganic carbon into organic nutrients via chemosynthesis.' },
        { label: 'C', text: 'Because hydrothermal vents occur along active tectonic boundaries, individual chimneys often go dormant after a few decades, forcing mobile vent species to disperse larvae across freezing abyssal plains to colonise newly active sites.' },
        { label: 'D', text: 'Astrobiologists now study Earth’s vent microbes as plausible analogues for life beneath the icy crusts of Jupiter’s moon Europa and Saturn’s moon Enceladus, where tidal friction warms hidden oceans.' }
      ],
      tasks: [
        {
          id: 'pm_04_t1',
          prompt: 'Which paragraph contains the following information?（哪一段包含下列信息）',
          statement: 'How the discovery of deep-ocean life challenged an established scientific belief.',
          options: ['Paragraph A', 'Paragraph B', 'Paragraph C', 'Paragraph D'],
          correctIndex: 0, displayAnswer: 'Paragraph A',
          evidencePara: 'A',
          stemTerm: 'challenged an established scientific belief',
          passageTerm: 'marine textbooks insisted that ... overturned that assumption overnight',
          explanation: 'A 段指出 1977 年热泉管虫群落的发现一夜之间推翻了海洋教科书“一切生态系统依赖光合作用”的定论 → 选 Paragraph A。',
          analysis: {
            locate: '定位词：challenged / established belief → A 段 "textbooks insisted ... overturned that assumption overnight"。',
            paraphrase: 'established scientific belief ↔ marine textbooks insisted；challenged ↔ overturned。',
            trap: '【高频套路】题干只要出现 challenged / overturned an assumption，90% 对应文中 textbooks insisted / scientists once believed。'
          }
        },
        {
          id: 'pm_04_t2',
          prompt: 'Which paragraph contains the following information?（哪一段包含下列信息）',
          statement: 'Implications of seabed vent organisms for searching for extraterrestrial life.',
          options: ['Paragraph A', 'Paragraph B', 'Paragraph C', 'Paragraph D'],
          correctIndex: 3, displayAnswer: 'Paragraph D',
          evidencePara: 'D',
          stemTerm: 'searching for extraterrestrial life',
          passageTerm: 'Astrobiologists ... plausible analogues for life beneath the icy crusts of Europa and Enceladus',
          explanation: 'D 段说明天体生物学家借热泉微生物类比木卫二、土卫二冰壳下的地外生命可能 → 选 Paragraph D。',
          analysis: {
            locate: '定位词：extraterrestrial life → D 段 "Astrobiologists ... life beneath the icy crusts of Jupiter’s moon Europa..."。',
            paraphrase: 'extraterrestrial life ↔ life on Jupiter’s moon Europa and Saturn’s moon Enceladus。',
            trap: '【专词联想】extraterrestrial（地球以外的）精准对应 astrobiologists + moons Europa / Enceladus。'
          }
        }
      ]
    }
  ];

  Data.HEADING_BANK = (Data.HEADING_BANK || []).concat(EXPANDED_HEADINGS);
  Data.SUMMARY_BANK = SUMMARY_BANK.concat(Data.SUMMARY_BANK || []);

  /* ==================== 3. Backfill Full 3-Part Analyses on 100% of Classic Items ==================== */
  function backfillDictationAnalysis() {
    (Data.DICTATION_BANK || []).forEach(function (item) {
      if (item.analysis && item.analysis.locate && item.analysis.paraphrase && item.analysis.trap) return;
      const stem = (item.paraphrase && item.paraphrase.stem) ? item.paraphrase.stem : (item.topic || '题干关键词');
      const match = (item.paraphrase && item.paraphrase.match) ? item.paraphrase.match : item.displayAnswer;
      item.analysis = {
        locate: '定位句：' + item.sentenceBefore + '___' + item.sentenceAfter + '。原句关键片段："' + item.spoken + '"',
        paraphrase: '题干「' + stem + '」↔ 录音「' + match + '」；落笔核对词数限制（' + (item.wordLimit || 'ONE WORD ONLY') + '）。',
        trap: '【' + (item.trapType || '高频考点') + '排雷】' + (item.hint || item.explanation || '注意单复数与易错字母拼写。')
      };
    });
  }

  function backfillDistractorAnalysis() {
    (Data.DISTRACTOR_BANK || []).forEach(function (item) {
      if (item.analysis && item.analysis.locate && item.analysis.paraphrase && item.analysis.trap) return;
      const turnLine = (item.lines || []).find(function (l) { return l.isTurnSignal; }) || (item.lines || [])[item.lines.length - 1];
      const stem = (item.paraphrase && item.paraphrase.stem) ? item.paraphrase.stem : (item.options && item.options[item.correctIndex]) || '';
      const match = (item.paraphrase && item.paraphrase.match) ? item.paraphrase.match : (item.turnSignalWord || '转折句');
      item.analysis = {
        locate: '转折定位信号「' + (item.turnSignalWord || 'However') + '」。真解原句："' + (turnLine ? turnLine.text : '') + '"',
        paraphrase: '正确选项「' + stem + '」↔ 音频转述「' + match + '」。',
        trap: '【干扰排雷】' + (item.trapExplanation || '前置选项虽在录音原词出现，但随后被转折/否定信号推翻。')
      };
    });
  }

  function backfillMapAnalysis() {
    (Data.MAP_BANK || []).forEach(function (mapItem) {
      (mapItem.missions || []).forEach(function (m) {
        if (m.analysis && m.analysis.locate && m.analysis.paraphrase && m.analysis.trap) return;
        m.analysis = {
          locate: '方位路径链：' + (m.keywords || m.target) + ' → 锁定坐标点 [' + m.correctPin + ']。',
          paraphrase: '地图高频方位替换：straight north / turn left(west) / turn right(east) / across from(opposite) / tucked on the south side。',
          trap: '【方位排雷】' + (m.explanation || '先确认出发入口与指南针 N 朝向，排除 ignore / rather than 后的近邻干扰点。')
        };
      });
    });
  }

  function backfillTfngAnalysis() {
    (Data.TFNG_BANK || []).forEach(function (passage) {
      (passage.claims || []).forEach(function (c) {
        if (c.analysis && c.analysis.locate && c.analysis.paraphrase && c.analysis.trap) return;
        const sent = c.evidenceIdx && passage.sentences ? passage.sentences.find(function (s) { return s.idx === c.evidenceIdx; }) : null;
        const locateText = sent
          ? ('证据锁定第 [' + c.evidenceIdx + '] 句："' + sent.text + '"')
          : ('全篇 5 句扫描完毕，未发现支持或反驳「' + (c.stemTerm || '该比较/推论') + '」的直接证据。');
        const paraText = c.verdict === 'NOT GIVEN'
          ? ('题干焦点「' + (c.stemTerm || '') + '」在原文中无对应比较或因果陈述（' + (c.passageTerm || '未提及') + '）。')
          : ('题干「' + (c.stemTerm || '') + '」↔ 原文「' + (c.passageTerm || '') + '」' + (c.verdict === 'FALSE' ? '（构成事实/范围直接矛盾）。' : '（语义完全一致）。'));
        const trapText = c.verdict === 'FALSE'
          ? '【F vs NG 分水岭】原文存在明确反义词或相反事实，非“未提及”，故必判 FALSE。'
          : (c.verdict === 'NOT GIVEN'
            ? '【NG 铁律】切忌用常识或外推脑补比较级/因果关系，原文没提即判 NOT GIVEN。'
            : '【TRUE 锚点】精准同义替换即真，切勿因为原文用词不同而误判 NG。');
        c.analysis = { locate: locateText, paraphrase: paraText, trap: trapText };
      });
    });
  }

  function backfillSynonymAnalysis() {
    (Data.SYNONYM_BANK || []).forEach(function (item) {
      if (item.analysis && item.analysis.locate && item.analysis.paraphrase && item.analysis.trap) return;
      const chain = (item.pairs || []).map(function (p) { return p.stem + ' ↔ ' + p.match + '（' + (p.note || '') + '）'; }).join('；');
      item.analysis = {
        locate: '本组聚焦【' + (item.topic || '剑雅核心同义替换') + '】（Band ' + (item.band || 6.5) + '），贯穿听力题干定位与阅读定位句。',
        paraphrase: '完整替换链：' + chain + '。',
        trap: '【破阵心法】雅思极少原词重现，须养成“见题干动词/名词，立刻在脑中预激活 2 个同义短语”的反射习惯。'
      };
    });
  }

  function backfillHeadingAnalysis() {
    (Data.HEADING_BANK || []).forEach(function (item) {
      if (item.analysis && item.analysis.locate && item.analysis.paraphrase && item.analysis.trap) return;
      const stem = (item.paraphrase && item.paraphrase.stem) ? item.paraphrase.stem : (item.options && item.options[item.correctIndex]) || '';
      const match = (item.paraphrase && item.paraphrase.match) ? item.paraphrase.match : (item.anchorQuote || '');
      item.analysis = {
        locate: '段落主旨锚点句："' + (item.anchorQuote || '') + '"。',
        paraphrase: '标题核心「' + stem + '」↔ 段落对应「' + match + '」。',
        trap: '【主旨排雷】' + (item.explanation || '优先抓段首主题句与 however/yet/consequently 后的逻辑重心，剔除局部细节干扰项。')
      };
    });
  }

  backfillDictationAnalysis();
  backfillDistractorAnalysis();
  backfillMapAnalysis();
  backfillTfngAnalysis();
  backfillSynonymAnalysis();
  backfillHeadingAnalysis();
})(window);
