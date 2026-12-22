import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";

const fresh = () => "e2e_"+randomUUID().replaceAll("-","").slice(0,9);
async function makeAccount(page:Page,name:string){
  const username=fresh();
  await page.goto("/");
  await page.getByRole("button",{name:"注册",exact:true}).click();
  await page.getByLabel("用户名").fill(username);
  await page.getByLabel("游戏昵称").fill(name);
  await page.getByLabel("密码",{exact:true}).fill("paperlantern123");
  await page.getByRole("button",{name:"注册并登录"}).click();
  await expect(page.getByText("● 已连接")).toBeVisible();
  return username;
}
test("original login scene, validation, password visibility and login persistence",async({page,request},info)=>{
  const errors:string[]=[];
  page.on("pageerror",error=>errors.push(error.message));
  const username=await makeAccount(page,"试客");
  await expect(page.getByRole("heading",{name:"江湖大厅",exact:true})).toBeVisible();
  await page.getByRole("button",{name:"退出登录"}).click();
  const input=page.getByLabel("密码",{exact:true});
  await page.getByLabel("用户名").fill(username);await input.fill("invalid123");
  await page.getByRole("button",{name:"显示密码"}).click();await expect(input).toHaveAttribute("type","text");
  await page.getByRole("button",{name:"隐藏密码"}).click();await expect(input).toHaveAttribute("type","password");
  await page.getByRole("button",{name:"进入大厅"}).click();
  await expect(page.getByRole("alert")).toContainText("密码");
  await expect(page.getByLabel("用户名")).toHaveValue(username);
  await expect(page.getByRole("heading",{name:"无名杀",exact:true})).toBeVisible();
  const w=await page.evaluate(()=>({view:innerWidth,body:document.documentElement.scrollWidth}));
  expect(w.body).toBeLessThanOrEqual(w.view+1);
  expect((await request.get("/illustrations/ink-river.jpg")).ok()).toBeTruthy();
  expect((await request.get("/illustrations/ink-river-small.jpg")).ok()).toBeTruthy();
  await page.screenshot({path:info.outputPath("login.png"),fullPage:true});
  await input.fill("paperlantern123");await page.getByRole("button",{name:"进入大厅"}).click();
  await expect(page.getByText("● 已连接")).toBeVisible();
  await page.reload();await expect(page.getByRole("heading",{name:"江湖大厅",exact:true})).toBeVisible();
  expect(errors).toEqual([]);
});

test("lobby searches, authenticates the locked room, and synchronizes seats and preparation",async({browser,baseURL},info)=>{
  const contexts=await Promise.all([0,1].map(()=>browser.newContext({
    baseURL,viewport:info.project.use.viewport??{width:1280,height:800},
    isMobile:info.project.use.isMobile??false,hasTouch:info.project.use.hasTouch??false,
  })));
  try{
    const host=await contexts[0]!.newPage(),guest=await contexts[1]!.newPage();
    const errors:string[]=[];
    for(const page of [host,guest])page.on("pageerror",e=>errors.push(e.message));
    await Promise.all([makeAccount(host,"鹤影"),makeAccount(guest,"江潮")]);
    const name="锁房"+randomUUID().slice(0,6);
    await host.getByRole("button",{name:"+ 创建房间"}).click();
    const create=host.getByRole("dialog");
    await create.getByLabel("房间名").fill(name);
    await create.getByLabel("最大人数").selectOption("8");
    await create.getByLabel("房间密码").fill("seatpassword");
    await create.getByRole("button",{name:"创建",exact:true}).click();
    await expect(host.locator(".ink-seat-tile")).toHaveCount(8);

    const search=guest.getByRole("searchbox",{name:"搜索房间"});
    await search.fill("无匹配"+randomUUID());
    await expect(guest.getByText("没有符合条件的房间")).toBeVisible();
    await search.fill(name);
    await expect(guest.locator(".ink-room-row")).toHaveCount(1);
    await guest.getByRole("button",{name:"刷新列表"}).click();
    await expect(search).toHaveValue(name);
    await guest.getByRole("button",{name:"八人",exact:true}).click();
    await expect(guest.locator(".ink-room-row")).toHaveCount(1);
    await guest.screenshot({path:info.outputPath("lobby.png"),fullPage:true});
    await guest.getByRole("button",{name:"加入房间"}).click();
    const join=guest.getByRole("dialog");
    await join.getByLabel("房间密码").fill("incorrect");
    await join.getByRole("button",{name:"加入",exact:true}).click();
    await expect(join.getByRole("alert")).toContainText("密码");
    await join.getByLabel("房间密码").fill("seatpassword");
    await join.getByRole("button",{name:"加入",exact:true}).click();
    await expect(guest.locator(".ink-seat-tile")).toHaveCount(8);
    await expect(host.getByRole("button",{name:"开始对局"})).toBeDisabled();
    await guest.getByRole("button",{name:"准备",exact:true}).click();
    await expect(host.getByRole("button",{name:"开始对局"})).toBeEnabled();
    await host.getByRole("button",{name:"+ 添加人机"}).first().click();
    await expect(guest.locator(".seat-ai")).toHaveCount(1);
    await host.getByRole("button",{name:"移除人机"}).first().click();
    await expect(guest.locator(".seat-ai")).toHaveCount(0);
    await expect(host.locator(".ink-pack-detail")).toHaveAttribute("open","");
    await host.screenshot({path:info.outputPath("prep.png"),fullPage:true});
    expect(errors).toEqual([]);
  }finally{await Promise.all(contexts.map(c=>c.close()));}
});
