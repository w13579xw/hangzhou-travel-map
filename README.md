# 湖山之间 · 杭州旅行地图

以手绘地图探索杭州的景点、美食和摩旅路线。适配手机与电脑。仓库提供独立的 Cloudflare Workers 入口，使用 D1 保存账号、收藏和相册索引，用 R2 存储用户发布的照片。

## 功能

- 按区县筛选并查看边界。放大地图显示附近景点，清除区县时保留视角。
- 点击景点查看相册、大图和摄影署名。登录后可以公开发布和删除自己的照片。
- 本机保存游客收藏、已去、待去和路线。登录后可选择将本机记录合并到个人账号。
- 以中国大陆手机号作为账号，日常登录只需手机号和密码。仅注册和找回密码需要短信验证。重置密码后旧会话失效，原有收藏保留。浏览地图无需登录。

## 本地运行

使用 Node.js 22.13 或更高版本，在仓库根目录执行以下命令。

```sh
npm ci
npm run db:local
npm run dev
```

打开终端打印的本地网址。无短信配置时游客模式可用，注册与找回密码暂停。已注册账号只需保留原有 AUTH_PHONE_KEY 即可登录。修改数据库表后需重新执行本地迁移。

```sh
npm test
npm run check
```

自动化测试在 Miniflare 内使用临时数据库，拦截所有外部请求模拟短信服务。测试不发送真实短信。构建检查仅进行部署预演。

## 配置阿里云号码认证

使用[号码认证服务的短信认证功能](https://help.aliyun.com/zh/pnvs/use-cases/sms-verify-for-individual-developers)。选择支持验证码和有效分钟数的赠送模板，使用专用 RAM 身份，仅授予 [SendSmsVerifyCode](https://help.aliyun.com/zh/pnvs/developer-reference/api-dypnsapi-2017-05-25-sendsmsverifycode) 与 [CheckSmsVerifyCode](https://help.aliyun.com/zh/pnvs/developer-reference/api-dypnsapi-2017-05-25-checksmsverifycode) 所需权限。启用前请确认可用额度、频控和费用。

本地开发将 `.dev.vars.example` 复制为 `.dev.vars` 后填写。生产环境通过 Workers 的加密变量或 `npx wrangler secret put 变量名` 单独配置。请勿将实际值提交到 Git。

| 变量 | 用途 |
| --- | --- |
| ALIBABA_CLOUD_ACCESS_KEY_ID | 专用 RAM 身份的 AccessKey ID |
| ALIBABA_CLOUD_ACCESS_KEY_SECRET | 对应的 AccessKey Secret |
| ALIYUN_SMS_SIGN_NAME | 号码认证控制台的赠送签名 |
| ALIYUN_SMS_TEMPLATE_CODE | 支持 `code` 和 `min` 的模板编号 |
| ALIYUN_SMS_SCHEME | 可选，留空使用默认方案 |
| AUTH_PHONE_KEY | 每个环境独立生成并妥善备份的随机密钥，建议使用 32 字节随机数编码成 64 位十六进制字符串 |

数据库通过带密钥的手机号摘要定位账号。直接更换 AUTH_PHONE_KEY 会导致既有账号无法匹配。密码以每个账号独立加盐的 scrypt 摘要保存。验证码由阿里云生成和核验，有效期 5 分钟。站内每个号码 60 秒内限发一次，24 小时内最多 8 次，全站 24 小时内最多 100 次。每次验证最多尝试 5 次。会话有效期 7 天，退出时服务端撤销会话。

## 独立部署

1. 在自己的 Cloudflare 账号创建 D1 数据库和 R2 存储桶。按实际资源修改 `wrangler.jsonc` 的数据库 ID 和资源名，绑定名保持 `DB`、`BUCKET`。
2. 执行 `npx wrangler d1 migrations apply DB --remote` 后，执行 `npx wrangler deploy`。根据需要配置上述加密变量。
3. 使用 HTTPS 测试完整注册、登录、收藏、退出和照片发布。公开运营前请根据实际需求配置费用告警、短信防刷、内容审核、隐私告知和账号恢复流程。

## 数据与素材

- 地图基于 [OpenFreeMap](https://openfreemap.org/)、[OpenMapTiles](https://openmaptiles.org/) 和 [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)，地形来自 [Mapzen](https://github.com/tilezen/joerd/blob/master/docs/attribution.md)，区县轮廓来自阿里云 DataV。
- 照片来源、作者和许可信息见 [景点数据](public/data.js) 和相册署名。部分图片经过缩放和格式转换。各项素材依原作者许可使用，转载时请保留相应署名与许可。
- [字体许可](public/font-license.txt) · [图标许可](public/icons-license.txt)。高德榜单为收录时的快照，地图路线仅供游览参考。
- 仓库不含线上用户数据、上传照片、托管平台凭据或短信密钥。
