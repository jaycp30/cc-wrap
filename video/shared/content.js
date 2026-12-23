// What each scene says, for every style. No colours, fonts or positions belong here.
// It turns stats.json into plain text and numbers, and picks the fallback when something is missing.
// Loaded as an ordinary script in the video, and imported by the tests.
(() => {
  // Must match the storyboard and the slots in index.html. A test checks both.
  const SCENES = [
    { id: "start", seconds: 3 },
    { id: "journey", seconds: 4 },
    { id: "tokens", seconds: 5 },
    { id: "models", seconds: 6 },
    { id: "guests", seconds: 4 },
    { id: "biggest-day", seconds: 4 },
    { id: "rhythm", seconds: 4 },
    { id: "tools", seconds: 4 },
    { id: "skills", seconds: 6 },
    { id: "mcp", seconds: 6 },
    { id: "shipped", seconds: 4 },
    { id: "personality", seconds: 6 },
    { id: "card", seconds: 4 },
  ];

  const CLAUDE_MODEL = /^(Opus|Sonnet|Haiku|Fable|Mythos) \d/;
  const LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const monthIndex = (date) => Number(date.slice(5, 7)) - 1;
  const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const SMALL = ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve"];
  const plural = (n, word) => (n === 1 ? word : `${word}s`);
  const count = (n, word) => `${n.toLocaleString("en-US")} ${plural(n, word)}`;
  const sum = (list, value) => list.reduce((total, item) => total + value(item), 0);
  const indexOfMax = (list) => list.indexOf(Math.max(...list));

  /** 23322000 becomes { digits: "23.3", unit: "million" }: at most three figures. */
  function shortNumber(n) {
    for (const [size, unit] of [[1e12, "trillion"], [1e9, "billion"], [1e6, "million"], [1e3, "thousand"]]) {
      // 0.9995 sends 999,950 to "1.0 million" instead of "1000 thousand".
      if (n >= size * 0.9995) {
        const value = n / size;
        return { digits: value >= 99.95 ? String(Math.round(value)) : value.toFixed(1), unit };
      }
    }
    return { digits: String(n), unit: "" };
  }

  function start(stats) {
    const month = monthIndex(stats.period.from);
    // The full stop is not in the text: it is the red dot that starts the story.
    // \u00a0 keeps "in" on the same line as the month.
    return { headline: month === 0 ? `This was your ${stats.year}` : `It started in\u00a0${LONG[month]}` };
  }

  function journey(stats) {
    const months = stats.months.filter((m) => m.activeDays > 0)
      .map((m) => ({ label: LONG[monthIndex(m.month)].slice(0, 3), name: LONG[monthIndex(m.month)], days: m.activeDays }));
    const biggest = months.reduce((best, m, i) => (m.days > months[best].days ? i : best), 0);
    return {
      months,
      biggest,
      activeDays: stats.totals.activeDays,
      headlineFor: (days) => count(days, "active day"),
      caption: months.length === 1 ? `All of it in ${months[0].name}.` : `${months[biggest].name} was the big one.`,
    };
  }

  function tokens(stats) {
    const { outputTokens, activeDays } = stats.totals;
    if (outputTokens > 0) {
      const caption = outputTokens < 100_000 ? "tokens. Every one counts." : "tokens. That is a lot of semicolons.";
      return { headline: "Claude wrote you", ...shortNumber(outputTokens), caption };
    }
    // The caption finishes the headline's sentence here, so it can't be rewritten.
    return { fixed: true, headline: "You showed up on", digits: String(activeDays), unit: activeDays === 1 ? "day" : "days", caption: "with Claude Code this year." };
  }

  /** 23322000 becomes "23.3M". Numbers under ten thousand stay whole. */
  function compact(n) {
    if (n < 10_000) return n.toLocaleString("en-US");
    const { digits, unit } = shortNumber(n);
    return digits.replace(/\.0$/, "") + { thousand: "K", million: "M", billion: "B", trillion: "T" }[unit];
  }

  /** [3, 4, 5, 8] becomes "Apr to Jun, Sep". Runs of two stay as a list. */
  function monthList(indexes) {
    const runs = [];
    for (const i of indexes) {
      if (runs.at(-1)?.at(-1) === i - 1) runs.at(-1).push(i);
      else runs.push([i]);
    }
    const short = (i) => LONG[i].slice(0, 3);
    return runs.map((run) => (run.length > 2 ? `${short(run[0])} to ${short(run.at(-1))}` : run.map(short).join(", "))).join(", ");
  }

  /** Adds up days per model name over the year, most days first. */
  function daysByName(uses) {
    const days = new Map();
    for (const { name, days: d } of uses) days.set(name, (days.get(name) ?? 0) + d);
    return [...days].map(([name, d]) => ({ name, days: d })).sort((a, b) => b.days - a.days || a.name.localeCompare(b.name));
  }

  /** One block per model that led a month, in the order they took over. */
  function models(stats) {
    const MOST_BLOCKS = 6;
    const led = new Map();
    for (const { month, models: [leader] } of stats.months) {
      if (!leader) continue;
      const block = led.get(leader.name) ?? { name: leader.name, days: 0, months: [] };
      block.days += leader.days;
      block.months.push(monthIndex(month));
      led.set(leader.name, block);
    }
    if (led.size === 0) return null;
    const all = [...led.values()];
    let blocks = all.map((b) => ({ name: b.name, days: b.days, label: `${monthList(b.months)}: ${count(b.days, "day")}` }));
    if (all.length > MOST_BLOCKS) {
      const big = new Set([...blocks].sort((a, b) => b.days - a.days).slice(0, MOST_BLOCKS - 1));
      const days = sum(blocks.filter((b) => !big.has(b)), (b) => b.days);
      blocks = [{ name: `${all.length - big.size} other models`, days, label: count(days, "day") }, ...blocks.filter((b) => big.has(b))];
    }
    return { headline: all.length === 1 ? `${all[0].name} led your year` : `${SMALL[all.length]} models led your year`, blocks };
  }

  /** Models from other companies. Claude used inside another tool is not a guest. */
  function guests(stats) {
    const MOST_BADGES = 6;
    const all = daysByName(stats.months.flatMap((m) => m.guests).filter((g) => !CLAUDE_MODEL.test(g.name)));
    if (all.length === 0) return null;
    const [first, second] = all, more = all.length - MOST_BADGES;
    let caption = `${first.name} came back most.`;
    if (!second) caption = "Your only visitor all year.";
    else if (second.days === first.days) caption = "They all signed the guest book.";
    if (more > 0) caption += ` And ${more} more dropped by.`;
    return {
      headline: all.length === 1 ? "Guest star" : "Guest stars",
      badges: all.slice(0, MOST_BADGES).map((g) => ({ name: g.name, label: count(g.days, "day") })),
      caption,
    };
  }

  /** `squares` is what the calendar shows: how many days, the empty cells before them, and which are marked. */
  function biggestDay(stats) {
    if (!stats.busiestDay) {
      const { longestStreak } = stats.totals, days = Math.min(longestStreak, 35);
      return {
        headline: "Your longest streak", digits: String(longestStreak), unit: longestStreak === 1 ? "day" : "days in a row",
        caption: longestStreak === 1 ? "Every streak starts with one." : "No gaps. We checked.",
        squares: { before: 0, days, isMarked: () => true },
      };
    }
    const { date, replies } = stats.busiestDay;
    const day = Number(date.slice(8, 10)), [year, month] = [Number(date.slice(0, 4)), monthIndex(date)];
    const weekdayOf = (d) => new Date(Date.UTC(year, month, d)).getUTCDay();
    const weekday = weekdayOf(day);
    // Mondays and weekends are the surprising ones.
    const remark = weekday === 0 || weekday === 1 || weekday === 6 ? `On a ${WEEKDAYS[weekday]}, no less.` : `It was a ${WEEKDAYS[weekday]}.`;
    return {
      headline: "Your biggest day", digits: String(day), unit: LONG[month],
      caption: `${replies.toLocaleString("en-US")} ${replies === 1 ? "reply" : "replies"} from Claude. ${remark}`,
      squares: { before: (weekdayOf(1) + 6) % 7, days: new Date(Date.UTC(year, month + 1, 0)).getUTCDate(), isMarked: (d) => d === day },
    };
  }

  const HOUR = (h) => ({ number: h % 12 || 12, half: h % 24 < 12 ? "am" : "pm" });
  const oneHour = (h) => `${HOUR(h).number} ${HOUR(h).half}`;
  function hourRange(from, to) {
    return HOUR(from).half === HOUR(to).half ? `${HOUR(from).number} to ${oneHour(to)}` : `${oneHour(from)} to ${oneHour(to)}`;
  }

  /** Bars around a clock: 24 hours, or 12 months when there is no hourly detail. `marked` are printed in red. */
  function rhythm(stats) {
    const { hours } = stats;
    if (Math.max(...hours) > 0) {
      const peak = indexOfMax(hours);
      // The busiest three hours in a row that include the peak, so the headline and the red bars agree.
      const windows = [peak + 22, peak + 23, peak].map((h) => [h % 24, (h + 1) % 24, (h + 2) % 24]);
      const best = windows[indexOfMax(windows.map((w) => sum(w, (h) => hours[h])))];
      return {
        headline: `You peak at ${oneHour(peak)}`, caption: `${hourRange(best[0], best[0] + 3)} is your power slot.`,
        center: oneHour(peak), bars: hours, marked: best, top: "midnight", bottom: "noon",
      };
    }
    const bars = Array(12).fill(0);
    for (const m of stats.months) bars[monthIndex(m.month)] = m.activeDays;
    const peak = indexOfMax(bars);
    return {
      headline: `You peaked in ${LONG[peak]}`, caption: `${count(bars[peak], "active day")} in one month.`,
      center: LONG[peak].slice(0, 3), bars, marked: [peak], top: "January", bottom: "July",
    };
  }

  function tools(stats) {
    const lanes = stats.tools.slice(0, 5).map(({ name, uses }) => ({ name, uses, label: uses.toLocaleString("en-US") }));
    if (lanes.length === 0) return null;
    const [first, second] = lanes;
    let caption = "It was never close.";
    if (!second) caption = "It ran unopposed.";
    else if (second.uses >= first.uses / 2) caption = `${second.name} put up a good fight.`;
    return { headline: `${first.name} came first`, caption, lanes };
  }

  /** People can name their own skills and servers, so a name can be any length. */
  const shorten = (name) => (name.length > 26 ? `${name.slice(0, 24)}...` : name);
  const ranked = (list) => list.slice(0, 10).map(({ name, uses }, i) => ({ rank: i + 1, name: shorten(name), uses, label: compact(uses) }));
  // Claude may replace these two headlines, so the note says what the list is. It always stays.
  function skills({ skills: list }) {
    if (list.length === 0) return null;
    return { headline: `Your top ${plural(list.length, "skill")}`, note: `Top slash ${plural(list.length, "command")}. Pure skill.`, strips: ranked(list) };
  }
  function mcp({ mcpServers: list }) {
    if (list.length === 0) return null;
    return { headline: "Always plugged in", note: `Top MCP ${plural(list.length, "server")}. No tip needed.`, cables: ranked(list) };
  }

  function shipped(stats) {
    const { commitsWithClaude: commits, pullRequests, projects, sessions } = stats.totals;
    const onProjects = projects > 0 ? `You worked on ${count(projects, "project")}.` : "";
    const say = (headline, total, word, caption) => ({ headline, total, unit: plural(total, word), caption, lines: Math.min(total, 400) });
    if (commits > 0) return say("Shipped together", commits, "commit", [pullRequests > 0 && `Plus ${count(pullRequests, "pull request")}.`, onProjects].filter(Boolean).join(" "));
    if (pullRequests > 0) return say("Shipped together", pullRequests, "pull request", onProjects);
    if (projects > 0) return say("You worked on", projects, "project", `Over ${count(sessions, "session")} with Claude.`);
    // The caption finishes the headline's sentence here, so it can't be rewritten.
    return { fixed: true, ...say("You sat down for", sessions, "session", "with Claude Code this year.") };
  }

  // The four parts of the day cover all 24 hours. The words follow "replies land".
  const DAY_PARTS = [
    { name: "Morning", when: "from 5 am to noon", hours: [5, 6, 7, 8, 9, 10, 11] },
    { name: "Afternoon", when: "from noon to 6 pm", hours: [12, 13, 14, 15, 16, 17] },
    { name: "Evening", when: "from 6 to 11 pm", hours: [18, 19, 20, 21, 22] },
    { name: "Late-Night", when: "from 11 pm to 5 am", hours: [23, 0, 1, 2, 3, 4] },
  ];

  /** The first rule that fits gives the second half of the name. */
  function personality(stats) {
    const { activeDays, longestStreak, projects, commitsWithClaude } = stats.totals;
    const kicker = "Your coding personality:";
    if (activeDays < 5) return { kicker, name: "The Fresh Start", reason: `${count(activeDays, "active day")} so far. Good things start small.` };
    let kind = "Tinkerer", because = `Active on ${activeDays} days.`;
    if (commitsWithClaude >= activeDays) [kind, because] = ["Builder", `Claude co-wrote ${count(commitsWithClaude, "commit")}.`];
    else if (longestStreak >= 14) [kind, because] = ["Marathoner", `Best streak: ${longestStreak} days.`];
    else if (projects >= 10) [kind, because] = ["Explorer", `Spread over ${projects} projects.`];

    const replies = sum(stats.hours, (n) => n);
    if (replies === 0) return { kicker, name: `The ${kind}`, reason: because };
    const shares = DAY_PARTS.map((part) => sum(part.hours, (h) => stats.hours[h]) / replies);
    const best = indexOfMax(shares), share = shares[best];
    const amount = share > 0.5 ? "Most" : `${Math.round(share * 100)}% of`;
    return { kicker, name: `The ${DAY_PARTS[best].name} ${kind}`, reason: `${amount} replies land ${DAY_PARTS[best].when}. ${because}` };
  }

  function card(stats) {
    const { totals } = stats;
    const favourite = daysByName(stats.months.flatMap((m) => m.models))[0];
    const tiles = [
      [totals.outputTokens, "tokens written"],
      [totals.activeDays, plural(totals.activeDays, "active day")],
      [totals.commitsWithClaude, plural(totals.commitsWithClaude, "commit")],
      [totals.longestStreak > 1 ? totals.longestStreak : 0, "days in a row"],
      [totals.pullRequests, plural(totals.pullRequests, "pull request")],
      [totals.projects, plural(totals.projects, "project")],
      [totals.sessions, plural(totals.sessions, "session")],
    ];
    return {
      headline: `My ${stats.year} in Claude Code`,
      tiles: tiles.filter(([n]) => n > 0).slice(0, 4).map(([n, label]) => ({ value: compact(n), label })),
      name: personality(stats).name,
      line: favourite ? `Most days with ${favourite.name}` : count(totals.sessions, "session"),
      small: "Unofficial. Not affiliated with Anthropic.",
    };
  }

  // The one line per scene that the user, or Claude, may replace. Every other text states a fact or fits a drawing.
  // `most` is how many characters fit, and `words` how many can be read before the line leaves: the strict check
  // asks for about 0.36 s plus 0.23 s a word. `lead` stays in front of the line.
  const LINES = [
    { scene: "journey", field: "caption", most: 29, words: 6 },
    { scene: "tokens", field: "caption", most: 30, words: 7, lead: "tokens. " },
    { scene: "guests", field: "caption", most: 50, words: 6 },
    { scene: "biggest-day", field: "caption", most: 50, words: 9 },
    { scene: "rhythm", field: "caption", most: 36, words: 8 },
    { scene: "tools", field: "caption", most: 44, words: 6 },
    { scene: "skills", field: "headline", most: 24, words: 5 },
    { scene: "mcp", field: "headline", most: 24, words: 5 },
    { scene: "shipped", field: "caption", most: 50, words: 9 },
    { scene: "personality", field: "reason", most: 65, words: 13 },
  ];
  const openLines = (content) => LINES.filter(({ scene }) => content[scene] && !content[scene].fixed);

  /** The lines that can be replaced in this person's video, with what they say now. */
  function slots(stats) {
    const content = buildContent(stats);
    return openLines(content).map(({ scene, field, most, words, lead = "" }) => {
      const { headline, headlineFor, name, digits, total, unit, [field]: line } = content[scene];
      // Everything on screen above the line, such as "Shipped together 212 commits".
      const above = [headline ?? headlineFor?.(stats.totals.activeDays) ?? name, digits ?? total?.toLocaleString("en-US"), unit, lead.trim()];
      return { scene, headline: field === "headline" ? "" : above.filter(Boolean).join(" "), line: line.slice(lead.length), most, words };
    });
  }

  /** Short phrases a line may use, with their unit, so that nobody has to retype a number. */
  function facts(stats) {
    const { totals, busiestDay } = stats, content = buildContent(stats);
    const favourite = daysByName(stats.months.flatMap((m) => m.models)), visitors = content.guests?.badges ?? [];
    // Only the real number one. If that name is hidden, the next one must not be called the top.
    const topName = ([first]) => first && !first.name.startsWith("Private ") && first.name;
    const total = (n, word) => n > 0 && count(n, word);
    const known = {
      year: String(stats.year),
      first_month: LONG[monthIndex(stats.period.from)],
      best_month: content.journey.months[content.journey.biggest].name,
      active_days: count(totals.activeDays, "active day"),
      longest_streak: totals.longestStreak > 1 && `${totals.longestStreak} days in a row`,
      busiest_date: busiestDay && `${LONG[monthIndex(busiestDay.date)]} ${Number(busiestDay.date.slice(8))}`,
      busiest_date_replies: busiestDay && `${busiestDay.replies.toLocaleString("en-US")} ${busiestDay.replies === 1 ? "reply" : "replies"}`,
      peak_time: content.rhythm.center,
      top_model: favourite[0]?.name,
      latest_month_top_model: stats.months.at(-1)?.models[0]?.name,
      top_visiting_model: visitors[0]?.name,
      top_tool: content.tools?.lanes[0].name,
      second_tool: content.tools?.lanes[1]?.name,
      top_skill: topName(stats.skills),
      top_mcp_server: topName(stats.mcpServers),
      commits: total(totals.commitsWithClaude, "commit"),
      pull_requests: total(totals.pullRequests, "pull request"),
      projects: total(totals.projects, "project"),
      sessions: total(totals.sessions, "session"),
      sub_agents: total(totals.subagents, "sub-agent"),
      personality: content.personality.name,
    };
    return Object.fromEntries(Object.entries(known).filter(([, value]) => value));
  }

  /**
   * Which scenes play, and when. A scene with nothing to say is left out and its seconds are dealt
   * out one at a time to the scenes from "models" on, so the video stays 60 seconds and no scene drags.
   */
  function schedule(content) {
    const shown = SCENES.filter((s) => content[s.id]).map((s) => ({ ...s }));
    const flexible = shown.slice(shown.findIndex((s) => s.id === "tokens") + 1);
    const spare = sum(SCENES, (s) => s.seconds) - sum(shown, (s) => s.seconds);
    for (let i = 0; i < spare; i++) flexible[i % flexible.length].seconds++;
    let at = 0;
    return shown.map((s) => { const start = at; at += s.seconds; return { ...s, start }; });
  }

  /** `lines` replaces built-in text, as { scene: text }. src/captions.ts has checked it. */
  function buildContent(stats, lines = {}) {
    const content = {
      start: start(stats), journey: journey(stats), tokens: tokens(stats), models: models(stats), guests: guests(stats),
      "biggest-day": biggestDay(stats), rhythm: rhythm(stats), tools: tools(stats), skills: skills(stats), mcp: mcp(stats),
      shipped: shipped(stats), personality: personality(stats), card: card(stats),
    };
    for (const { scene, field, lead = "" } of openLines(content)) {
      if (lines[scene]) content[scene][field] = lead + lines[scene];
    }
    return { ...content, schedule: schedule(content) };
  }

  globalThis.CCWrap = { SCENES, buildContent, slots, facts, shortNumber, compact };
})();
