const PHASES = ["晨间筹备", "午市经营", "晚市经营", "收摊结算"];

const state = {
  day: 1,
  phaseIndex: 0,
  silver: 320,
  reputation: 4,
  traffic: 3,
  safety: 3,
  govAttention: 1,
  relations: {
    market: 0,
    regulars: 0,
    constable: 0
  },
  inventory: {
    rice: 12,
    meat: 8,
    veg: 10,
    wine: 9
  },
  finances: {
    todayRevenue: 0,
    todayCost: 0
  },
  tags: new Set(["初开业"]),
  logs: [],
  staff: [
    { name: "阿禾", role: "掌勺", skill: 3, fatigue: 1, loyalty: 3 },
    { name: "小栓", role: "跑堂", skill: 2, fatigue: 1, loyalty: 2 }
  ],
  currentEvent: null
};

const els = {
  sidebarTrigger: document.querySelector("#sidebar-trigger"),
  sidebar: document.querySelector("#tavern-sidebar"),
  sidebarClose: document.querySelector("#sidebar-close"),
  pageButtons: [...document.querySelectorAll(".page-btn")],
  pageContents: [...document.querySelectorAll("[data-page-content]")],
  pagePrev: document.querySelector("#page-prev"),
  pageNext: document.querySelector("#page-next"),
  pageIndicator: document.querySelector("#page-indicator"),
  dayLine: document.querySelector("#day-line"),
  phaseLine: document.querySelector("#phase-line"),
  coreStats: document.querySelector("#core-stats"),
  inventoryStats: document.querySelector("#inventory-stats"),
  staffList: document.querySelector("#staff-list"),
  tagList: document.querySelector("#tag-list"),
  eventTag: document.querySelector("#event-tag"),
  eventTitle: document.querySelector("#event-title"),
  eventText: document.querySelector("#event-text"),
  optionList: document.querySelector("#option-list"),
  logList: document.querySelector("#log-list"),
  resultNote: document.querySelector("#result-note"),
  nextDayBtn: document.querySelector("#next-day-btn"),
  freeInput: document.querySelector("#free-input"),
  freeActionBtn: document.querySelector("#free-action-btn"),
  summaryDialog: document.querySelector("#summary-dialog"),
  summaryContent: document.querySelector("#summary-content"),
  summaryCloseBtn: document.querySelector("#summary-close-btn")
};

const PAGE_ORDER = ["play", "stats", "logs"];
let currentPageIndex = 0;

function updatePageDisplay() {
  const currentPage = PAGE_ORDER[currentPageIndex];
  els.pageContents.forEach((node) => {
    node.classList.toggle("hidden", node.dataset.pageContent !== currentPage);
  });
  els.pageButtons.forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.page === currentPage);
  });
  els.pageIndicator.textContent = `${currentPageIndex + 1} / ${PAGE_ORDER.length}`;
}

function setPageByName(name) {
  const idx = PAGE_ORDER.indexOf(name);
  if (idx === -1) return;
  currentPageIndex = idx;
  updatePageDisplay();
}

function flipPage(step) {
  currentPageIndex = (currentPageIndex + step + PAGE_ORDER.length) % PAGE_ORDER.length;
  updatePageDisplay();
}

function openSidebar() {
  els.sidebar.classList.add("open");
  els.sidebar.setAttribute("aria-hidden", "false");
}

function closeSidebar() {
  els.sidebar.classList.remove("open");
  els.sidebar.setAttribute("aria-hidden", "true");
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function rand(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function withChance(rate) {
  return Math.random() < rate;
}

function addLog(text) {
  state.logs.unshift(`第${state.day}天·${PHASES[state.phaseIndex]}：${text}`);
  state.logs = state.logs.slice(0, 28);
}

function adjust(delta) {
  if (!delta) return;
  Object.entries(delta).forEach(([key, value]) => {
    if (key.startsWith("inventory.")) {
      const item = key.split(".")[1];
      state.inventory[item] = clamp(state.inventory[item] + value, 0, 99);
      return;
    }
    if (key.startsWith("relations.")) {
      const rel = key.split(".")[1];
      state.relations[rel] = clamp(state.relations[rel] + value, -5, 10);
      return;
    }
    if (key === "todayRevenue") {
      state.finances.todayRevenue = Math.max(0, state.finances.todayRevenue + value);
      state.silver += value;
      return;
    }
    if (key === "todayCost") {
      state.finances.todayCost = Math.max(0, state.finances.todayCost + value);
      state.silver = Math.max(0, state.silver - value);
      return;
    }
    if (key === "staffFatigueAll") {
      state.staff.forEach((s) => {
        s.fatigue = clamp(s.fatigue + value, 0, 8);
      });
      return;
    }
    if (key === "staffLoyaltyAll") {
      state.staff.forEach((s) => {
        s.loyalty = clamp(s.loyalty + value, 0, 8);
      });
      return;
    }
    state[key] = clamp(state[key] + value, 0, 999);
  });
}

function formatDelta(delta) {
  if (!delta) return "无变化";
  const chunks = [];
  Object.entries(delta).forEach(([key, value]) => {
    const sign = value > 0 ? "+" : "";
    const labelMap = {
      silver: "银两",
      reputation: "口碑",
      traffic: "客流",
      safety: "治安",
      govAttention: "官府关注",
      todayRevenue: "营业收入",
      todayCost: "经营成本",
      staffFatigueAll: "全员疲劳",
      staffLoyaltyAll: "全员忠诚",
      "inventory.rice": "米",
      "inventory.meat": "肉",
      "inventory.veg": "菜",
      "inventory.wine": "酒",
      "relations.market": "商贩关系",
      "relations.regulars": "常客关系",
      "relations.constable": "捕快关系"
    };
    const cls = value >= 0 ? "delta-pos" : "delta-neg";
    chunks.push(`<span class="${cls}">${labelMap[key] || key}${sign}${value}</span>`);
  });
  return chunks.join(" / ");
}

function pushTag(tag) {
  state.tags.add(tag);
}

function removeTag(tag) {
  state.tags.delete(tag);
}

function weightedPick(pool) {
  const available = pool
    .filter((item) => !item.when || item.when(state))
    .map((item) => ({ ...item, weight: item.weight || 1 }));
  if (!available.length) return null;
  const total = available.reduce((sum, item) => sum + item.weight, 0);
  let point = Math.random() * total;
  for (const item of available) {
    point -= item.weight;
    if (point <= 0) return item;
  }
  return available[available.length - 1];
}

const MORNING_EVENTS = [
  {
    id: "morning_procure",
    title: "东市传来新货",
    text: "米行和酒坊都在促销，但你只能集中谈一边。选错可能让午市备料不足。",
    tag: "晨间采购",
    options: [
      {
        label: "去米行压价：多买主食稳住出餐",
        effect: { todayCost: 36, "inventory.rice": 6, "relations.market": 1 },
        note: "你和米行掌柜聊熟了，米价暂时下来了。"
      },
      {
        label: "去酒坊签短约：冲高利润酒水",
        effect: { todayCost: 50, "inventory.wine": 5, traffic: 1 },
        note: "酒坊愿意先供货，晚市有机会卖高价酒。"
      },
      {
        label: "两边都去，靠伙计搬运（冒风险）",
        dynamic: () => {
          const risky = withChance(0.45);
          return risky
            ? {
                effect: { todayCost: 82, "inventory.rice": 4, "inventory.wine": 3, staffFatigueAll: 1 },
                note: "货是到了，但伙计累得够呛。"
              }
            : {
                effect: { todayCost: 82, "inventory.rice": 5, "inventory.wine": 4, "relations.market": 1 },
                note: "你当天手脚利落，双线采购成功。"
              };
        }
      }
    ]
  },
  {
    id: "morning_staff",
    weight: 0.8,
    title: "牙行送来两个求职者",
    text: "一位能干但脾气硬，一位老实但手慢。你是否扩编人手？",
    tag: "晨间招募",
    options: [
      {
        label: "雇脾气硬的老跑堂（工资高）",
        action: () => {
          state.staff.push({ name: "赵魁", role: "跑堂", skill: 4, fatigue: 0, loyalty: 2 });
          adjust({ todayCost: 45, traffic: 1 });
          pushTag("硬脾气员工");
          return { note: "赵魁上岗，前厅周转更快，但后续管理压力会上升。", effect: { todayCost: 45, traffic: 1 } };
        }
      },
      {
        label: "雇老实学徒（便宜稳定）",
        action: () => {
          state.staff.push({ name: "阿庆", role: "学徒", skill: 1, fatigue: 0, loyalty: 4 });
          adjust({ todayCost: 22, "relations.regulars": 1 });
          return { note: "阿庆愿意慢慢学，暂时效率一般。", effect: { todayCost: 22, "relations.regulars": 1 } };
        }
      },
      {
        label: "不招，先观察",
        effect: { reputation: 1 },
        note: "你把预算压住了，专注今日服务质量。"
      }
    ]
  },
  {
    id: "morning_prep",
    weight: 0.8,
    title: "开门前最后决策",
    text: "今天是大晴天，街面热闹。你打算用什么策略开局？",
    tag: "晨间策略",
    options: [
      {
        label: "挂“酒菜八折”旗子，抢客流",
        effect: { todayCost: 18, traffic: 2, reputation: -1 },
        note: "客流提升明显，但有人觉得你在打价格战。"
      },
      {
        label: "主推招牌炖肉，稳口碑",
        effect: { "inventory.meat": -2, reputation: 2, traffic: 1 },
        note: "招牌菜赢得评价，常客愿意带新客。"
      },
      {
        label: "开局送一壶薄酒（控成本）",
        effect: { "inventory.wine": -1, traffic: 1, "relations.regulars": 1 },
        note: "你用小恩惠换来热闹气氛。"
      }
    ]
  }
];

const MID_EVENTS = [
  {
    id: "mid_richguest",
    title: "午市来了讲排场的行商",
    text: "行商要一桌上等酒席，还暗示如果满意会介绍商队常来。",
    tag: "午市贵客",
    options: [
      {
        label: "全力招待（高成本搏大单）",
        dynamic: () => {
          const score = state.reputation + state.staff.reduce((s, p) => s + p.skill, 0);
          if (score > 9) {
            return {
              effect: { todayCost: 30, todayRevenue: 120, reputation: 2, "relations.regulars": 1 },
              note: "贵客非常满意，桌上谈成后续商队包席。"
            };
          }
          return {
            effect: { todayCost: 30, todayRevenue: 58, reputation: -1 },
            note: "席面够体面，但流程有些乱，收益一般。"
          };
        }
      },
      {
        label: "建议他尝试普通酒席，控制风险",
        effect: { todayRevenue: 62, reputation: 1 },
        note: "你稳健应对，虽没爆赚但口碑稳定。"
      },
      {
        label: "婉拒高规格要求，专注翻台",
        effect: { traffic: 1, todayRevenue: 40, reputation: -1 },
        note: "你把注意力放在大众客流，贵客有些不悦。"
      }
    ]
  },
  {
    id: "mid_conflict",
    weight: 1.1,
    when: (s) => s.govAttention > 0 || s.safety < 4,
    title: "邻桌醉汉起冲突",
    text: "两桌客人因敬酒礼数争执，若处理不当会影响后续客流。",
    tag: "午市冲突",
    options: [
      {
        label: "请捕快朋友出面（需关系）",
        when: (s) => s.relations.constable >= 1,
        effect: { safety: 2, todayCost: 12, "relations.constable": 1, govAttention: 1 },
        note: "冲突很快平息，但官府对你店关注升高。"
      },
      {
        label: "你亲自调解并赔一壶酒",
        effect: { "inventory.wine": -1, safety: 1, reputation: 1, todayCost: 8 },
        note: "你稳住局势，客人给了个面子。"
      },
      {
        label: "让伙计强行清场",
        dynamic: () => {
          const totalSkill = state.staff.reduce((sum, p) => sum + p.skill, 0);
          return totalSkill >= 6
            ? { effect: { safety: 1, traffic: -1, reputation: -1 }, note: "场子清了，但气氛受损。" }
            : { effect: { safety: -1, traffic: -2, reputation: -2 }, note: "清场失败，几桌客人直接走了。" };
        }
      }
    ]
  },
  {
    id: "mid_supply",
    weight: 0.9,
    when: (s) => s.inventory.wine <= 3 || s.inventory.meat <= 3,
    title: "库存告急",
    text: "午市进行到一半，后厨提醒主料将见底，你要临时调度。",
    tag: "午市补给",
    options: [
      {
        label: "暂停接单，紧急补货",
        effect: { todayCost: 35, "inventory.meat": 4, "inventory.wine": 2, traffic: -1 },
        note: "短暂降速换来后续稳定供给。"
      },
      {
        label: "临时改菜单，主推清爽小菜",
        effect: { "inventory.veg": -2, reputation: 1, todayRevenue: 38 },
        note: "你机动调菜，客人觉得新鲜。"
      },
      {
        label: "硬撑到晚市再说",
        effect: { todayRevenue: 26, reputation: -1, traffic: -1 },
        note: "午市勉强撑住，但评价有所下滑。"
      }
    ]
  }
];

const NIGHT_EVENTS = [
  {
    id: "night_festival",
    title: "夜里赶上灯会尾场",
    text: "街上人潮涌动，你可以冲量，也可以走精品路线。",
    tag: "晚市客潮",
    options: [
      {
        label: "临时加座，主打快出菜",
        dynamic: () => {
          const fatigue = state.staff.reduce((sum, p) => sum + p.fatigue, 0);
          return fatigue > 8
            ? { effect: { todayRevenue: 95, staffFatigueAll: 2, reputation: -1 }, note: "赚到了，但出菜节奏失衡。" }
            : { effect: { todayRevenue: 112, staffFatigueAll: 1, traffic: 1 }, note: "高峰接住了，晚市爆单。" };
        }
      },
      {
        label: "限量精品酒席，提高单价",
        effect: { "inventory.wine": -2, "inventory.meat": -2, todayRevenue: 104, reputation: 1 },
        note: "你把高毛利菜品卖了起来。"
      },
      {
        label: "保守经营，提前收摊",
        effect: { todayRevenue: 52, staffFatigueAll: -1, safety: 1 },
        note: "收入一般，但团队状态得以恢复。"
      }
    ]
  },
  {
    id: "night_gov",
    weight: 0.85,
    when: (s) => s.govAttention >= 2,
    title: "夜间抽查",
    text: "衙门巡检上门核账，重点看你酒税和安全。",
    tag: "晚市检查",
    options: [
      {
        label: "规矩交账，按章办事",
        effect: { todayCost: 20, govAttention: -1, safety: 1, reputation: 1 },
        note: "你少赚一点，但风险明显降低。"
      },
      {
        label: "找熟识捕快说情（需关系）",
        when: (s) => s.relations.constable >= 2,
        effect: { todayCost: 10, govAttention: -2, "relations.constable": -1 },
        note: "这次顺利过关，但人情账欠下了。"
      },
      {
        label: "强硬顶回去",
        effect: { govAttention: 2, reputation: -2, todayRevenue: -18 },
        note: "客人看在眼里，后果比你预想更重。"
      }
    ]
  },
  {
    id: "night_regular",
    weight: 0.95,
    when: (s) => s.relations.regulars >= 1,
    title: "常客提议办雅集",
    text: "几位文人想包下角落办诗酒会，你要不要接这笔生意？",
    tag: "晚市雅集",
    options: [
      {
        label: "接受：包场半区，走氛围路线",
        effect: { todayRevenue: 86, "inventory.wine": -2, reputation: 2, traffic: -1 },
        note: "雅集成功，酒馆格调抬了上去。"
      },
      {
        label: "只接散桌，不让包场",
        effect: { todayRevenue: 70, traffic: 1, reputation: 0 },
        note: "你保住翻台效率，收益稳定。"
      },
      {
        label: "请他们改日再来",
        effect: { "relations.regulars": -1, todayRevenue: 36 },
        note: "今晚没出问题，但错过了高质量客群。"
      }
    ]
  }
];

const FREE_ACTION_RULES = [
  {
    keys: ["买", "酒"],
    apply: () => ({
      effect: { todayCost: 40, "inventory.wine": 4, "relations.market": 1 },
      note: "你临时跑去酒坊补货，晚市议价能力增强。"
    })
  },
  {
    keys: ["买", "肉"],
    apply: () => ({
      effect: { todayCost: 35, "inventory.meat": 4, "inventory.veg": 1 },
      note: "你补充了肉和时蔬，后厨可做更多硬菜。"
    })
  },
  {
    keys: ["招", "伙计"],
    apply: () => {
      state.staff.push({ name: `临工${rand(10, 99)}`, role: "临时工", skill: 2, fatigue: 0, loyalty: 1 });
      return { effect: { todayCost: 20, traffic: 1 }, note: "你临时招到一位帮手，翻台效率提升。" };
    }
  },
  {
    keys: ["涨价"],
    apply: () => ({
      effect: { todayRevenue: 32, reputation: -1, traffic: -1 },
      note: "涨价立刻提高客单，但部分熟客不满。"
    })
  },
  {
    keys: ["降价"],
    apply: () => ({
      effect: { todayRevenue: 18, traffic: 2, reputation: 1 },
      note: "薄利多销策略见效，门口排起队。"
    })
  },
  {
    keys: ["休息"],
    apply: () => ({
      effect: { staffFatigueAll: -1, traffic: -1, reputation: 1 },
      note: "你主动放缓节奏，服务细节更稳。"
    })
  },
  {
    keys: ["聊天"],
    apply: () => ({
      effect: { "relations.regulars": 1, reputation: 1 },
      note: "你和客人聊出不少消息，熟客黏性提高。"
    })
  },
  {
    keys: ["捕快"],
    apply: () => ({
      effect: { todayCost: 12, "relations.constable": 1, safety: 1 },
      note: "你请巡街捕快喝了一壶，夜里更安稳。"
    })
  },
  {
    keys: ["宣传"],
    apply: () => ({
      effect: { todayCost: 16, traffic: 2, reputation: 1 },
      note: "你找街头说书人帮忙宣传，客流上升。"
    })
  }
];

function fallbackFreeAction() {
  const mood = rand(1, 3);
  if (mood === 1) {
    return {
      effect: { reputation: 1, "relations.regulars": 1 },
      note: "你这步策略偏向人情经营，慢热但有效。"
    };
  }
  if (mood === 2) {
    return {
      effect: { todayRevenue: 24, staffFatigueAll: 1 },
      note: "你让全店压榨效率，短期收益上来了。"
    };
  }
  return {
    effect: { todayCost: 12, safety: 1, traffic: 1 },
    note: "你投入一点成本做现场管理，风险和客流都更平衡。"
  };
}

function generateEventByPhase() {
  const phase = PHASES[state.phaseIndex];
  if (phase === "晨间筹备") return weightedPick(MORNING_EVENTS);
  if (phase === "午市经营") return weightedPick(MID_EVENTS);
  if (phase === "晚市经营") return weightedPick(NIGHT_EVENTS);
  return null;
}

function validateOption(option) {
  if (option.when && !option.when(state)) return false;
  return true;
}

function applyResult(result) {
  if (!result) return;
  adjust(result.effect);
  if (result.addTag) pushTag(result.addTag);
  if (result.removeTag) removeTag(result.removeTag);
  addLog(result.note || "你做出了一个决策。");
  showResult(result.note || "执行完成。", result.effect);
}

function executeOption(rawOption) {
  let result = null;
  if (rawOption.dynamic) {
    result = rawOption.dynamic();
  } else if (rawOption.action) {
    result = rawOption.action();
  } else {
    result = { effect: rawOption.effect, note: rawOption.note };
  }
  applyResult(result);
  goNextPhase();
}

function showResult(note, delta) {
  els.resultNote.classList.remove("hidden", "bad");
  if ((delta?.reputation || 0) < 0 || (delta?.traffic || 0) < 0) {
    els.resultNote.classList.add("bad");
  }
  els.resultNote.innerHTML = `<strong>结果：</strong>${note}<br><small>${formatDelta(delta)}</small>`;
}

function renderStats() {
  els.dayLine.textContent = `第 ${state.day} 天`;
  els.phaseLine.textContent = `阶段：${PHASES[state.phaseIndex]}`;
  const core = [
    `银两：${state.silver}`,
    `口碑：${state.reputation}`,
    `客流：${state.traffic}`,
    `治安：${state.safety}`,
    `官府关注：${state.govAttention}`,
    `商贩关系：${state.relations.market}`,
    `常客关系：${state.relations.regulars}`,
    `捕快关系：${state.relations.constable}`
  ];
  els.coreStats.innerHTML = core.map((x) => `<li>${x}</li>`).join("");
  els.inventoryStats.innerHTML = Object.entries(state.inventory)
    .map(([k, v]) => `<li>${{ rice: "米", meat: "肉", veg: "菜", wine: "酒" }[k]}：${v}</li>`)
    .join("");
  els.staffList.innerHTML = state.staff
    .map(
      (s) =>
        `<li>${s.name} · ${s.role}<span class="staff-sub">手艺${s.skill} / 疲劳${s.fatigue} / 忠诚${s.loyalty}</span></li>`
    )
    .join("");
  els.tagList.innerHTML = [...state.tags].map((tag) => `<li>${tag}</li>`).join("") || "<li>无</li>";
  els.logList.innerHTML = state.logs.map((x) => `<li>${x}</li>`).join("");
}

function renderEvent() {
  if (PHASES[state.phaseIndex] === "收摊结算") {
    renderSummaryPhase();
    return;
  }
  const event = generateEventByPhase();
  if (!event) {
    state.phaseIndex += 1;
    renderEvent();
    return;
  }
  state.currentEvent = event;
  els.eventTag.textContent = event.tag || PHASES[state.phaseIndex];
  els.eventTitle.textContent = event.title;
  els.eventText.textContent = event.text;
  els.optionList.innerHTML = "";
  els.resultNote.classList.add("hidden");

  const options = (event.options || []).filter(validateOption);
  options.forEach((option) => {
    const btn = document.createElement("button");
    btn.textContent = option.label;
    btn.addEventListener("click", () => executeOption(option));
    els.optionList.appendChild(btn);
  });
}

function calcDailyOpsCost() {
  const staffCost = state.staff.length * 6;
  const fatiguePenalty = state.staff.reduce((sum, p) => sum + Math.max(0, p.fatigue - 4), 0) * 2;
  const stockPressure = state.inventory.meat + state.inventory.wine < 6 ? 10 : 0;
  return staffCost + fatiguePenalty + stockPressure;
}

function settleDay() {
  const opCost = calcDailyOpsCost();
  adjust({ todayCost: opCost });
  const profit = state.finances.todayRevenue - state.finances.todayCost;
  if (profit >= 80) {
    adjust({ reputation: 1, "relations.regulars": 1 });
  }
  if (profit < 20) {
    adjust({ reputation: -1 });
  }
  if (state.inventory.wine <= 1) {
    pushTag("缺酒预警");
  } else {
    removeTag("缺酒预警");
  }
  state.staff.forEach((s) => {
    s.fatigue = clamp(s.fatigue + 1, 0, 8);
    s.loyalty = clamp(s.loyalty + (profit >= 60 ? 1 : 0) - (s.fatigue >= 7 ? 1 : 0), 0, 8);
  });
  return { profit, opCost };
}

function renderSummaryPhase() {
  const { profit, opCost } = settleDay();
  els.eventTag.textContent = "收摊结算";
  els.eventTitle.textContent = "今日经营已结束";
  els.eventText.textContent =
    "你清点账本与库存，准备规划下一天。点击“进入下一天”后，会触发新的随机经营局面。";
  els.optionList.innerHTML = `
    <button id="show-summary-btn">查看今日详细结算</button>
  `;
  document.querySelector("#show-summary-btn")?.addEventListener("click", () => {
    showSummaryDialog(profit, opCost);
  });
  els.nextDayBtn.classList.remove("hidden");
  addLog(`收摊结算：收入${state.finances.todayRevenue}，成本${state.finances.todayCost}，利润${profit}。`);
  renderStats();
}

function showSummaryDialog(profit, opCost) {
  const status = profit >= 80 ? "大赚一笔" : profit >= 20 ? "稳健经营" : "经营吃紧";
  const tags = [...state.tags].join("、") || "无";
  els.summaryContent.innerHTML = `
    <p>今日收入：<strong>${state.finances.todayRevenue}</strong></p>
    <p>今日总成本：<strong>${state.finances.todayCost}</strong>（含运营成本${opCost}）</p>
    <p>今日利润：<strong>${profit}</strong>（${status}）</p>
    <p>当前标签：${tags}</p>
  `;
  els.summaryDialog.showModal();
}

function goNextPhase() {
  state.phaseIndex += 1;
  renderStats();
  renderEvent();
}

function startNextDay() {
  state.day += 1;
  state.phaseIndex = 0;
  state.finances.todayRevenue = 0;
  state.finances.todayCost = 0;
  els.nextDayBtn.classList.add("hidden");
  addLog("新的一天开始，你重新安排采购与人手。");
  renderStats();
  renderEvent();
}

function normalizeInput(text) {
  return text.trim().replace(/\s+/g, "");
}

function runFreeAction() {
  const raw = normalizeInput(els.freeInput.value);
  if (!raw) {
    showResult("你还没有输入策略。", null);
    return;
  }
  const matched = FREE_ACTION_RULES.find((rule) => rule.keys.every((key) => raw.includes(key)));
  const result = matched ? matched.apply(raw) : fallbackFreeAction();
  applyResult(result);
  state.staff.forEach((s) => {
    if (raw.includes("休息")) {
      s.fatigue = clamp(s.fatigue - 1, 0, 8);
    }
    if (raw.includes("激励")) {
      s.loyalty = clamp(s.loyalty + 1, 0, 8);
    }
  });
  if (raw.includes("开分店")) {
    adjust({ todayCost: 80, reputation: 2, traffic: 1 });
    addLog("你开始筹备分店，短期烧钱但提升了市场预期。");
  }
  els.freeInput.value = "";
  renderStats();
}

els.sidebarTrigger.addEventListener("click", openSidebar);
els.sidebarClose.addEventListener("click", closeSidebar);
els.pageButtons.forEach((btn) => {
  btn.addEventListener("click", () => setPageByName(btn.dataset.page));
});
els.pagePrev.addEventListener("click", () => flipPage(-1));
els.pageNext.addEventListener("click", () => flipPage(1));
els.nextDayBtn.addEventListener("click", startNextDay);
els.summaryCloseBtn.addEventListener("click", () => els.summaryDialog.close());
els.freeActionBtn.addEventListener("click", runFreeAction);

function boot() {
  addLog("你在城南巷口开起了新酒馆，目标是把它做成全城第一。");
  updatePageDisplay();
  renderStats();
  renderEvent();
}

boot();
