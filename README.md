# 卡带盒 Kadaihe

卡带盒是一款面向 Nintendo Switch 和 Switch 2 收藏者的安卓工具。用它记录实体卡带、数字版游戏、主机和配件，管理心愿和借还，并核算售出盈亏。本分支包含 2.6.28 完整源码。

## 界面预览

| 收藏库 | 卡带详情 | 心愿单 |
| :---: | :---: | :---: |
| <img src="docs/screenshots/collection.jpg" width="230" alt="收藏库的卡带封面网格和投入统计"> | <img src="docs/screenshots/detail.jpg" width="230" alt="卡带详情的封面背景、购入记录和游玩进度"> | <img src="docs/screenshots/wishlist.jpg" width="230" alt="心愿单的目标价和已购入按钮"> |

## 主要功能

- **卡带柜**支持扫码、中文游戏名联想、日版封面下载、手动选图和实拍留存。可快捷显示实体卡带或数字版，并按类别排序。

- **主机和配件仓**记录购入信息，支持分类、排序和投入统计。可在详情中按件数登记借出、归还和售出。借出和售出记录同步到流转收藏库。

- **心愿单和流转**支持目标价、购入或借入转换、借还提醒、运费与租金。可以提前登记借入计划。新登记的借出和售出默认按 0.6% 计算平台服务费，也可修改费率。

- **预售**列出收藏库中的实体卡带，可填写预售价、预计运费、出售平台和备注。预计盈亏已扣除购入价和预计运费，成交时可登记售出。

- **视图切换**可在卡带柜、主机和配件仓、心愿单和已售的左下角选择单栏、双列或三列。各页面分别记住选择。

- **统计**汇总投入、单张均价、每月购入、区域分布、系列进度和游戏分类，并单独列出配件净投入。点开系列可查看目录并辨认已收藏版本，点开分类可查看在库卡带。

- **封面交互**支持长按编辑或删除，详情页下拉可看完整盒面。数字版详情用裁切后的封面展示游戏。

- **导入和备份**支持 CSV 导入收藏卡带、CSV 导出和包含照片的 ZIP 备份与恢复。收藏记录保存在设备上。

## 主机和配件仓

<img src="docs/screenshots/peijian.jpg" width="230" alt="收藏库的配件仓">

## 安装

[从 GitHub Releases 下载已发布的安卓 APK（2.6.6）](https://github.com/mindworke/kadaihe/releases/download/v2.5/kadaihe-2.6.6.apk)

需要 Android 8.0（API 26）或以上。更新签名一致的安装包时，可以直接覆盖安装。ZIP 备份可在「设置与备份」中导出。

## 日版封面下载

App 联网后可从公开封面库查找和下载日版封面。[打开公开封面库](https://kadaihe-cover-downloads.primeaster16.chatgpt.site/)

1. 新增或编辑卡带时，输入游戏的中文名。有明确匹配时，App 会自动下载封面。看到好几个结果，就选你手上那一版，比如 Switch 2 普通版或游戏钥匙卡。
2. 没找到合适的图，可以点「查找日版封面」再试，也可以拍照或从相册换一张。

状态选为「数字版」时，App 会按游戏名和平台匹配美区任天堂商店主视觉。首批目录包含 13 个游戏版本。匹配到的横图会下载到本地，也可以从相册换图。已有的数字版记录可在编辑页补图。

## 源码结构

- `app/java` 存放安卓入口、扫码、备份、通知和封面库接口。
- `app/assets` 存放界面、收藏和配件管理、中文名称索引及 CSV 处理。
- `app/res` 存放图标和安卓主题资源。

扫码使用 [ZXing Core](https://github.com/zxing/zxing)，许可证随源码放在 `app/assets/licenses/zxing.txt`。Nintendo 和 Nintendo Switch 是其权利人的商标。卡带盒是独立收藏工具。

## 构建与测试

在 Linux 中准备 JDK 17 或以上、Bash 4 或以上、`curl`、`zip`，并安装 Android SDK Platform 35 和 Build-Tools 35.0.0。

```bash
git clone --single-branch --branch latest-source https://github.com/mindworke/kadaihe.git
cd kadaihe
export ANDROID_SDK_ROOT=/path/to/android-sdk
bash build.sh
```

脚本从 Maven Central 下载固定版本的 ECJ 和 ZXing 并核验 SHA-256，默认生成 `build/Kadaihe-2.6.28-debug.apk`。覆盖安装需要使用原 APK 的包名和签名。发布构建使用本地的 `KADAIBOX_KEYSTORE`、`KADAIBOX_KEY_ALIAS`、`KADAIBOX_KEYSTORE_PASSWORD` 和可选的 `KADAIBOX_KEY_PASSWORD` 环境变量。覆盖从 2.6.17 开始发布的 `cn.kadai.box.preview` 安装包时，设置 `KADAIBOX_APPLICATION_ID=cn.kadai.box.preview` 并使用该安装包的原签名密钥。

使用 Node.js 20 或以上运行界面回归测试。

```bash
npm ci
npx playwright install chromium
npm test
```

已有本机 Chromium 时，可以通过 `PLAYWRIGHT_CHROMIUM_EXECUTABLE` 指定路径。

## 协作开发

后续从 `latest-source` 拉取完整源码，每次 App 更新验证后同步到该分支。协作细节见 [AGENTS.md](AGENTS.md)。
