import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";

test("register, start a room, reload during general selection, play and leave",async({page})=>{
  const browserErrors:string[] = [];
  const missingCritical:string[] = [];
  page.on("pageerror",err=>browserErrors.push(err.message));
  page.on("response",r=>{if(r.status() >= 400 && /\/(image|assets\/animation|font)\//.test(r.url())) missingCritical.push(r.url());});
  const login = "test_" + randomUUID().slice(0,8);
  await page.goto("/");
  await page.getByRole("button",{name:"注册",exact:true}).click();
  await page.getByLabel("用户名").fill(login); await page.getByLabel("游戏昵称").fill("试玩玩家");
  await page.getByLabel("密码",{exact:true}).fill("localtest123"); await page.getByRole("button",{name:"注册并登录"}).click();
  await expect(page.getByText("● 已连接")).toBeVisible();
  await page.getByRole("button",{name:"+ 创建房间"}).click();
  const modal=page.locator(".modal");
  await modal.locator("select").nth(1).selectOption("2");
  await modal.getByRole("button",{name:"创建",exact:true}).click();
  await page.getByRole("button",{name:"开始对局"}).click();
  let dialog=page.getByRole("dialog"); await expect(dialog).toBeVisible();
  const firstLabel=await dialog.locator(".ty-char-option").first().getAttribute("aria-label");
  await page.reload();
  dialog=page.getByRole("dialog"); await expect(dialog).toBeVisible();
  await expect(dialog.locator(".ty-char-option").first()).toHaveAttribute("aria-label",firstLabel!);
  await dialog.locator(".ty-char-option").first().click();
  await expect(page.locator(".player.ty-seat")).toHaveCount(2);
  await expect(page.locator(".handcards-tray .ty-card").first()).toBeVisible({timeout:20000});
  await expect(page.locator(".player .avatar").first()).toHaveJSProperty("complete",true);
  const width=await page.evaluate(()=>({doc:document.documentElement.scrollWidth,view:innerWidth}));
  expect(width.doc).toBeLessThanOrEqual(width.view+1);
  await page.getByRole("button",{name:"战报",exact:true}).click();
  await expect(page.locator(".ty-log-drawer")).not.toHaveClass(/collapsed/);
  await page.getByRole("button",{name:"隐藏战报",exact:true}).click();
  await page.getByRole("button",{name:"退出",exact:true}).click();
  await expect(page.getByRole("button",{name:"+ 创建房间"})).toBeVisible();
  expect(missingCritical).toEqual([]); expect(browserErrors).toEqual([]);
});

test("two independent browsers chat, keep a draft, ready up, and both receive their own hands",async({browser,baseURL},testInfo)=>{
  // Independent browser storage and sockets: this is not a switch-account simulation.
  const contexts=await Promise.all([0,1].map(()=>browser.newContext({baseURL,
    viewport:testInfo.project.use.viewport??{width:1280,height:800},isMobile:testInfo.project.use.isMobile??false,hasTouch:testInfo.project.use.hasTouch??false})));
  try {
    const pages = await Promise.all(contexts.map(c=>c.newPage()));
    await Promise.all(pages.map(async(page,i)=>{
      await page.goto("/"); await page.getByRole("button",{name:"注册",exact:true}).click();
      await page.getByLabel("用户名").fill("t_"+randomUUID().slice(0,8));
      await page.getByLabel("游戏昵称").fill(i===0?"甲玩家":"乙玩家");await page.getByLabel("密码",{exact:true}).fill("only-for-test");
      await page.getByRole("button",{name:"注册并登录"}).click();await expect(page.getByText("● 已连接")).toBeVisible();
    }));
    const [host,guest]=pages as [typeof pages[number],typeof pages[number]];
    await host.getByRole("button",{name:"+ 创建房间"}).click();const form=host.locator(".modal");
    const roomName="联机验收"+randomUUID().slice(0,6);
    await form.getByLabel("房间名").fill(roomName);
    await form.locator("select").nth(1).selectOption("2");await form.getByRole("button",{name:"创建",exact:true}).click();
    await guest.locator(".ink-room-row").filter({hasText:roomName}).getByRole("button",{name:"加入房间"}).click();
    await expect(host.locator(".ink-seat-grid").getByText("乙玩家",{exact:true})).toBeVisible();
    await host.getByPlaceholder("输入聊天内容...").fill("尚未发送的草稿");
    await guest.getByPlaceholder("输入聊天内容...").fill("准备开局");await guest.getByPlaceholder("输入聊天内容...").press("Enter");
    await expect(host.getByText("准备开局",{exact:false}).last()).toBeVisible();
    await expect(host.getByPlaceholder("输入聊天内容...")).toHaveValue("尚未发送的草稿");
    await guest.getByRole("button",{name:"准备",exact:true}).click();await host.getByRole("button",{name:"开始对局"}).click();
    await Promise.all(pages.map(page=>page.getByRole("dialog").locator(".ty-char-option").first().click()));
    await Promise.all(pages.map(page=>expect(page.locator(".handcards-tray .ty-card").first()).toBeVisible({timeout:20000})));
    for (const [i,p] of pages.entries()) {
      await expect(p.locator(".player.ty-seat")).toHaveCount(2);
      const mine=p.locator(".handcards-tray .ty-card");expect(await mine.count()).toBeGreaterThan(0);
      if(i===0) await p.screenshot({path:testInfo.outputPath("table-"+testInfo.project.name+".png")});
    }
  } finally { await Promise.all(contexts.map(c=>c.close())); }
});

test("eight players can use the independent Yingbian deck at this viewport",async({page},info)=>{
  await page.goto("/");await page.getByRole("button",{name:"注册",exact:true}).click();
  await page.getByLabel("用户名").fill("e_"+randomUUID().slice(0,8));await page.getByLabel("游戏昵称").fill("八人席");
  await page.getByLabel("密码",{exact:true}).fill("fixture-account");await page.getByRole("button",{name:"注册并登录"}).click();
  await expect(page.getByText("● 已连接")).toBeVisible();
  await page.getByRole("button",{name:"+ 创建房间"}).click();const modal=page.locator(".modal");
  await modal.locator("select").nth(1).selectOption("8");await modal.getByRole("button",{name:"创建",exact:true}).click();
  await page.getByRole("button",{name:"应变篇 (独立牌堆 161 张)"}).click();
  await expect(page.getByRole("button",{name:"应变篇 (独立牌堆 161 张)"})).toHaveClass(/active/);
  await expect(page.getByRole("button",{name:"标准包 (108张)"})).not.toHaveClass(/active/);
  await page.getByRole("button",{name:"开始对局"}).click();
  await page.getByRole("dialog").locator(".ty-char-option").first().click();
  await expect(page.locator(".handcards-tray .ty-card").first()).toBeVisible({timeout:20000});
  const seats=page.locator(".player.ty-seat");await expect(seats).toHaveCount(8);
  const viewport=page.viewportSize()!;
  for (const seat of await seats.all()) {
    const r=await seat.boundingBox(); expect(r).not.toBeNull();expect(r!.width).toBeGreaterThan(35);
    expect(r!.x).toBeGreaterThanOrEqual(-2);expect(r!.x+r!.width).toBeLessThanOrEqual(viewport.width+2);
    expect(r!.y).toBeGreaterThanOrEqual(-2);expect(r!.y+r!.height).toBeLessThanOrEqual(viewport.height+2);
  }
  await expect(page.locator(".handcards-tray .ty-card").first()).toBeInViewport();
  // Deterministic regression for the native portrait's 350x464 layout dimensions.
  // The actual renderer may not emit a skill event at this exact snapshot.
  const overlays=await page.locator("#arena").evaluate(arena=>{
    const banner=document.createElement("div");banner.className="fx-skill-banner";
    const picture=document.createElement("img");picture.className="fx-skill-portrait";picture.width=350;picture.height=464;banner.appendChild(picture);
    const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");svg.setAttribute("class","target-lines-svg");arena.append(banner,svg);
    const result={banner:getComputedStyle(banner).position,svg:getComputedStyle(svg).position,portrait:picture.clientHeight};
    banner.remove();svg.remove();return result;
  });
  expect(overlays).toEqual({banner:"absolute",svg:"absolute",portrait:48});
  await page.screenshot({path:info.outputPath("eight-seats.png")});
  await page.getByRole("button",{name:"退出",exact:true}).click();
});
