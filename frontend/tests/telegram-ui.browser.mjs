/** Playwright browser_run_code script. No external test dependencies. */
async (page) => {
  let stage = "entry form";
  const assert = {
    equal(actual, expected) { if (actual !== expected) throw new Error(`Expected ${JSON.stringify(expected)}, received ${JSON.stringify(actual)}`); },
    notEqual(actual, expected) { if (actual === expected) throw new Error(`Unexpected ${JSON.stringify(actual)}`); },
    ok(value) { if (!value) throw new Error(`Assertion failed: ${stage}`); },
    deepEqual(actual, expected) { if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error(`Expected ${JSON.stringify(expected)}, received ${JSON.stringify(actual)}`); },
  };
  const failures = [];
  const reports = [];
  const submitted = [];
  let failActions = false;
  let failPlans = false;
  let failHistory = false;
  let newUser = false;
  let failEntrySave = true;
  let failProfileSave = false;
  let delayProfileSave = false;
  let releaseProfileSave;
  let user = { utgid: 123456, name: "Александр", gender: "Male", date_of_birth: 946684800, height: 180, weight: 76.8, goal: "Maintain", physical_activity: "Medium" };
  const day = new Date();
  day.setHours(0, 0, 0, 0);
  const now = day.getTime() / 1000;
  const plans = Array.from({ length: 7 }, (_, index) => ["Food", "Activity"].map((type) => ({
    id: `p-${index}-${type}`, utgid: user.utgid, date: now + index * 86400, type,
    calories_to_consume: 2200, calories_to_burn: 500, recommendation: "Добавь овощи к обеду и не забывай пить воду. ".repeat(12),
  }))).flat();
  const actions = [{ id: "sample", utgid: user.utgid, date: now + 36000, activity_name: "Овсяная каша с бананом и грецкими орехами", calories: 450, type: "Food", weight_grams: 300, protein_grams: 15, fat_grams: 12, carb_grams: 60 }];
  const pageError = (error) => failures.push(error.message);
  page.on("pageerror", pageError);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    const respond = (data, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(data) });
    if (url.hostname === "telegram.org") return route.fulfill({ contentType: "application/javascript", body: `
      const callbacks = new Map(); const back = new Set();
      window.__telegramMock = { callbacks, back, closing: false };
      window.__confirmCount = 0;
      window.confirm = () => { window.__confirmCount += 1; return window.__acceptLeave === true; };
      window.__photoURLs = { created: [], revoked: [] };
      const createURL = URL.createObjectURL.bind(URL), revokeURL = URL.revokeObjectURL.bind(URL);
      URL.createObjectURL = (file) => { const url = createURL(file); window.__photoURLs.created.push(url); return url; };
      URL.revokeObjectURL = (url) => { window.__photoURLs.revoked.push(url); revokeURL(url); };
      window.Telegram = { WebApp: {
        initData: '', initDataUnsafe: { user: { id: 123456, first_name: 'Александр' } },
        expand() {}, setHeaderColor() {},
        get viewportStableHeight() { return window.__mockHeight || innerHeight; },
        safeAreaInset: { top: 0, bottom: 0, left: 0, right: 0 }, contentSafeAreaInset: { top: 0, bottom: 0, left: 0, right: 0 },
        onEvent(name, fn) { if (!callbacks.has(name)) callbacks.set(name, new Set()); callbacks.get(name).add(fn); },
        offEvent(name, fn) { callbacks.get(name)?.delete(fn); },
        enableClosingConfirmation() { window.__telegramMock.closing = true; },
        disableClosingConfirmation() { window.__telegramMock.closing = false; },
        BackButton: { show() {}, hide() {}, onClick(fn) { back.add(fn); }, offClick(fn) { back.delete(fn); } }
      }};
      window.WebSocket = class {
        static OPEN = 1; readyState = 0;
        constructor() { queueMicrotask(() => { this.readyState = 1; this.onopen?.({}); }); }
        send() { queueMicrotask(() => this.onmessage?.({ data: 'Добавляй записи в дневник и следи за своим прогрессом.' })); }
        close() { this.readyState = 3; this.onclose?.({}); }
      };
    ` });
    if (!url.pathname.startsWith("/api/")) return route.continue();
    if (url.pathname.endsWith("/weight-history")) {
      if (failHistory) return respond({ error: "test failure" }, 503);
      if (route.request().method() === "POST") return respond({ utgid: user.utgid, ...route.request().postDataJSON() });
      return respond(Array.from({ length: 7 }, (_, index) => ({ utgid: user.utgid, date: now - (6 - index) * 86400, weight: 78 - index * 0.2, height: 180 })));
    }
    if (url.pathname.endsWith("/actions")) {
      if (route.request().method() === "POST") {
        if (failEntrySave) return respond({ error: "test failure" }, 503);
        const value = route.request().postDataJSON(); submitted.push(value); return respond({ id: "created", ...value });
      }
      if (failActions) return respond({ error: "test failure" }, 503);
      return respond(actions.filter((action) => !url.searchParams.get("type") || action.type === url.searchParams.get("type")));
    }
    if (url.pathname.endsWith("/plans")) {
      if (failPlans) return respond({ error: "test failure" }, 503);
      return respond(plans.filter((plan) => !url.searchParams.get("type") || plan.type === url.searchParams.get("type")));
    }
    if (newUser) return respond({ error: "record not found" }, 404);
    if (route.request().method() === "PUT") {
      if (failProfileSave) return respond({ error: "test failure" }, 503);
      if (delayProfileSave) await new Promise((resolve) => { releaseProfileSave = resolve; });
      user = { ...user, ...route.request().postDataJSON() };
    }
    return respond(user);
  });

  try {
    await page.goto("http://127.0.0.1:5173/today/food");
    await page.getByRole("heading", { name: "Сегодня", exact: true }).waitFor();
    const advice = page.locator("details").filter({ hasText: "Совет Рафика" });
    assert.equal(await advice.getAttribute("open"), null);
    await page.getByRole("button", { name: "Добавить", exact: true }).click();
    const modal = page.getByRole("dialog", { name: "Добавить блюдо", exact: true });
    await modal.waitFor();
    assert.equal(await page.locator("#root").evaluate((root) => root.inert), true);
    await modal.getByRole("textbox", { name: "Название блюда" }).fill("Проверка черновика");
    const upload = modal.locator('input[type="file"]').last();
    await upload.setInputFiles("frontend/src/assets/logo.png");
    await modal.getByLabel(/Комментарий/).fill("Без масла");
    const photoURL = await modal.getByRole("img", { name: "Выбранное фото блюда" }).getAttribute("src");
    await modal.getByRole("button", { name: "Выбрать дату" }).click();
    await modal.getByLabel("Дата записи", { exact: true }).fill("2027-01-15");
    assert.equal(await modal.getByRole("textbox", { name: "Название блюда" }).inputValue(), "Проверка черновика");
    assert.equal(await modal.getByLabel(/Комментарий/).inputValue(), "Без масла");
    assert.equal(await modal.getByRole("img", { name: "Выбранное фото блюда" }).getAttribute("src"), photoURL);
    await upload.setInputFiles("frontend/src/assets/logo.png");
    await page.waitForFunction((url) => window.__photoURLs.revoked.includes(url), photoURL);
    await modal.getByRole("button", { name: "Убрать фото", exact: true }).click();
    assert.equal(await modal.getByRole("img", { name: "Выбранное фото блюда" }).count(), 0);
    await upload.setInputFiles("frontend/src/assets/logo.png");
    assert.ok(page.url().endsWith("/today/food"));
    await modal.getByLabel("Калории, ккал", { exact: true }).fill("300");
    await modal.getByLabel("Вес блюда, г", { exact: true }).fill("200");

    // Both endpoints of the tab sequence remain inside the portalled modal.
    await modal.getByRole("button", { name: "Добавить запись", exact: true }).focus();
    await page.keyboard.press("Tab");
    assert.equal(await modal.evaluate((element) => element.contains(document.activeElement)), true);
    await modal.getByRole("button", { name: "Закрыть", exact: true }).click();
    assert.equal(await modal.isVisible(), true);
    assert.equal(await page.evaluate(() => window.__telegramMock.closing), true);
    await page.evaluate(() => [...window.__telegramMock.back].forEach((callback) => callback()));
    assert.equal(await modal.isVisible(), true);
    assert.equal(await page.evaluate(() => window.__confirmCount), 2);
    await modal.getByRole("button", { name: "Добавить запись", exact: true }).click();
    await modal.locator("footer").getByRole("alert").waitFor();
    assert.equal(await modal.getByRole("textbox", { name: "Название блюда" }).inputValue(), "Проверка черновика");
    assert.equal(await modal.getByRole("img", { name: "Выбранное фото блюда" }).count(), 1);
    failEntrySave = false;
    await modal.getByRole("button", { name: "Добавить запись", exact: true }).click();
    await modal.waitFor({ state: "hidden" });
    assert.equal(submitted.length, 1);
    const saved = new Date(submitted[0].date * 1000);
    assert.equal(saved.getFullYear(), 2027);
    assert.equal(saved.getMonth(), 0);
    assert.equal(saved.getDate(), 15);
    assert.equal(await page.locator("#root").evaluate((root) => root.inert), false);
    assert.equal(await page.evaluate(() => window.__photoURLs.created.every((url) => window.__photoURLs.revoked.includes(url))), true);
    assert.equal(await page.getByRole("button", { name: "Добавить", exact: true }).evaluate((element) => element === document.activeElement), true);
    await page.getByRole("button", { name: "Добавить", exact: true }).click();
    await modal.getByRole("textbox", { name: "Название блюда" }).fill("Этот черновик можно удалить");
    await page.evaluate(() => { window.__acceptLeave = true; [...window.__telegramMock.back].forEach((callback) => callback()); });
    await modal.waitFor({ state: "hidden" });
    await page.evaluate(() => { window.__acceptLeave = false; });
    assert.equal(submitted.length, 1);
    reports.push("inline date retains text/photo/comment; photo URL cleanup; failed save retains draft; modal focus/inert/restore; accepted/cancelled close and Telegram back");

    stage = "profile dirty navigation";
    await page.getByRole("button", { name: "Профиль", exact: true }).click();
    await page.getByRole("button", { name: "Редактировать", exact: true }).click();
    await page.getByLabel("Имя", { exact: true }).fill("Другое имя");
    await page.getByRole("button", { name: "Чат", exact: true }).click();
    assert.ok(page.url().endsWith("/profile/edit"));
    for (const width of [320, 360, 375, 390, 430]) {
      stage = `profile layout ${width}`;
      await page.setViewportSize({ width, height: 812 });
      await page.getByLabel("Белки, г", { exact: true }).scrollIntoViewIfNeeded();
      const geometry = await page.evaluate(() => ({ width: innerWidth, scroll: document.documentElement.scrollWidth, fields: [...document.querySelectorAll('input[inputmode="numeric"]')].map((element) => ({ width: element.clientWidth, font: getComputedStyle(element).fontSize })) }));
      assert.equal(geometry.scroll, width);
      assert.ok(geometry.fields.every((field) => field.width >= 90 && Number.parseFloat(field.font) >= 16));
    }
    await page.getByLabel("Белки, г", { exact: true }).fill("0");
    await page.getByRole("button", { name: "Сохранить изменения" }).click();
    assert.equal(await page.getByLabel("Белки, г", { exact: true }).getAttribute("aria-invalid"), "true");
    await page.waitForFunction(() => document.activeElement?.getAttribute("data-profile-field") === "protein_grams");
    assert.equal(await page.getByLabel("Белки, г", { exact: true }).evaluate((element) => element === document.activeElement), true);
    await page.getByLabel("Белки, г", { exact: true }).fill("125");
    failProfileSave = true;
    await page.getByRole("button", { name: "Сохранить изменения" }).click();
    await page.locator(".bottom-action").getByRole("alert").waitFor();
    assert.equal(await page.getByLabel("Имя", { exact: true }).inputValue(), "Другое имя");
    failProfileSave = false;
    delayProfileSave = true;
    await page.getByRole("button", { name: "Сохранить изменения" }).click();
    await page.waitForFunction(() => document.querySelector(".bottom-action button")?.disabled);
    for (const name of ["Рост в сантиметрах", "Вес в килограммах", "День рождения", "Месяц рождения", "Год рождения"]) {
      const picker = page.getByRole("listbox", { name, exact: true });
      const selected = await picker.getAttribute("aria-activedescendant");
      await picker.press("ArrowDown");
      assert.equal(await picker.getAttribute("aria-activedescendant"), selected);
      await picker.getByRole("option").first().click({ force: true });
      assert.equal(await picker.getAttribute("aria-activedescendant"), selected);
    }
    releaseProfileSave();
    delayProfileSave = false;
    await page.getByRole("heading", { name: "Профиль", exact: true }).waitFor();
    reports.push("profile dirty-tab guard; 320–430px targets; inline macro error and bottom save");

    await page.getByRole("button", { name: "Открыть сегодняшний день" }).click();
    await page.getByRole("button", { name: "Активность", exact: true }).click();
    await page.getByRole("button", { name: "Календарь", exact: true }).click();
    await page.setViewportSize({ width: 320, height: 812 });
    const calendarTargets = await page.locator("button[aria-pressed]").evaluateAll((elements) => elements.map((element) => ({ width: element.getBoundingClientRect().width, height: element.getBoundingClientRect().height })));
    assert.ok(calendarTargets.every((target) => target.width >= 44 && target.height >= 44));
    await page.locator('button[aria-current="date"]').click();
    assert.ok(page.url().endsWith("/today/activity"));
    reports.push("calendar targets; selecting today preserves the activity section");

    stage = "chat geometry";
    await page.getByRole("button", { name: "Чат", exact: true }).click();
    await page.getByRole("textbox", { name: "Сообщение для Рафика" }).fill("Привет");
    await page.getByRole("button", { name: "Отправить", exact: true }).click();
    await page.getByText("Добавляй записи в дневник и следи за своим прогрессом.", { exact: true }).waitFor();
    await page.evaluate(() => {
      window.__mockHeight = 440;
      window.Telegram.WebApp.safeAreaInset.top = 24;
      window.Telegram.WebApp.contentSafeAreaInset.top = 32;
      [...window.__telegramMock.callbacks.get("viewportChanged")].forEach((callback) => callback());
    });
    await page.waitForFunction(() => document.documentElement.style.getPropertyValue("--app-viewport-height") === "440px");
    await page.waitForFunction(() => { const rect = document.querySelector("textarea")?.getBoundingClientRect(); return rect && rect.top >= 56 && rect.bottom <= 440; });
    const chatGeometry = await page.getByRole("textbox", { name: "Сообщение для Рафика" }).boundingBox();
    assert.ok(chatGeometry.y >= 56 && chatGeometry.y + chatGeometry.height <= 440);
    await page.evaluate(() => { window.__mockHeight = undefined; window.Telegram.WebApp.safeAreaInset.top = 0; window.Telegram.WebApp.contentSafeAreaInset.top = 0; [...window.__telegramMock.callbacks.get("viewportChanged")].forEach((callback) => callback()); });
    reports.push("chat messages; Telegram viewport and safe-area event geometry");

    failActions = true; failPlans = true; failHistory = true;
    await page.goto("http://127.0.0.1:5173/today/food");
    await page.getByText("Не удалось загрузить записи.", { exact: true }).waitFor();
    await page.getByText("Не удалось загрузить план.", { exact: true }).waitFor();
    assert.equal(await page.getByText("Записей пока нет. Нажми «Добавить», чтобы начать.", { exact: true }).count(), 0);
    failActions = false; failPlans = false;
    await page.getByRole("alert").filter({ hasText: "Не удалось загрузить записи." }).getByRole("button", { name: "Повторить", exact: true }).click();
    await page.getByRole("button", { name: "Редактировать блюдо: Овсяная каша с бананом и грецкими орехами", exact: true }).waitFor();
    await page.getByRole("alert").filter({ hasText: "Не удалось загрузить план." }).getByRole("button", { name: "Повторить", exact: true }).click();
    await page.getByText("Не удалось загрузить план.", { exact: true }).waitFor({ state: "hidden" });
    failActions = true;
    await page.getByRole("button", { name: "Профиль", exact: true }).click();
    await page.getByText("Не удалось загрузить историю измерений.", { exact: true }).waitFor();
    await page.getByText("Не удалось загрузить историю калорий.", { exact: true }).waitFor();
    failActions = false; failHistory = false;
    await page.getByRole("alert").filter({ hasText: "Не удалось загрузить историю измерений." }).getByRole("button", { name: "Повторить", exact: true }).click();
    await page.getByRole("heading", { name: "Динамика веса", exact: true }).waitFor();
    await page.getByRole("alert").filter({ hasText: "Не удалось загрузить историю калорий." }).getByRole("button", { name: "Повторить", exact: true }).click();
    await page.getByText("Не удалось загрузить историю калорий.", { exact: true }).waitFor({ state: "hidden" });
    reports.push("partial startup failure stays in app; errors are not empty/zero success states; section retries recover");

    stage = "onboarding wheel geometry";
    failActions = false; failPlans = false; failHistory = false; newUser = true;
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto("http://127.0.0.1:5173/");
    await page.getByRole("button", { name: "Начать", exact: true }).click();
    await page.getByRole("heading", { name: "Как тебя зовут?", exact: true }).waitFor();
    assert.notEqual(await page.evaluate(() => document.activeElement?.tagName), "INPUT");
    await page.getByRole("button", { name: "Далее", exact: true }).click();
    await page.getByRole("button", { name: "Мужской", exact: true }).click();
    await page.getByRole("button", { name: "Далее", exact: true }).click();
    await page.getByRole("heading", { name: "Твоя дата рождения", exact: true }).waitFor();
    const wheel = page.getByRole("listbox", { name: "День", exact: true });
    await wheel.focus();
    await wheel.press("Home");
    await page.waitForFunction(() => document.querySelector('[role="listbox"][aria-label="День"]')?.getAttribute("aria-activedescendant")?.endsWith("-0"));
    await wheel.press("ArrowDown");
    await page.waitForFunction(() => document.querySelector('[role="listbox"][aria-label="День"]')?.getAttribute("aria-activedescendant")?.endsWith("-1"));
    const wheelBounds = await page.getByRole("listbox").evaluateAll((elements) => elements.map((element) => ({ left: element.getBoundingClientRect().left, right: element.getBoundingClientRect().right })));
    assert.ok(wheelBounds.every((rect, index) => rect.left >= 0 && rect.right <= 320 && (index === 0 || rect.left >= wheelBounds[index - 1].right)));
    reports.push("onboarding no forced keyboard; narrow birthday columns; wheel keyboard selection");
    assert.deepEqual(failures, []);

    return reports;
  } finally {
    releaseProfileSave?.();
    page.off("pageerror", pageError);
    await page.unroute("**/*");
  }
}
