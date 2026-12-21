# 梗图制作器

[正式页面](https://issane.cn/apps/meme-maker/)由原生 HTML、CSS 和 Canvas 组成。应用目录和创作页都指向同一入口。先选版式，再从共用图库拖图或点击替换。标题、配文、榜单档名和对照栏名都可以点画布上的文字修改。缩放与位置藏在「高级自定义」中。

## 新建与继续编辑

- 选择版式直接打开空白画布。首次编辑时自动建稿，浏览版式不会产生空作品。编辑器中的「新建空白」「从模板新建」「另存副本」每次都会创建独立作品。模板只读，原作品不被替换。旧的 template 链接仍可直接打开示例，第一次编辑自动建稿。
- 首页可继续最近的作品。「我的作品」按最后修改时间排列，可以打开、重命名或确认删除。每份作品的撤销记录只在本页保留。文件名与画布标题可分开设置。
- 草稿保存在当前浏览器的 localStorage，键为 `meme-maker.work.v1.<uuid>`，包括版式、文字、公共素材 ID 和裁剪参数。刷新可恢复作品，清除站点数据会丢失草稿。存储不可用时页面提示仅本页有效。导出 PNG 可保留成品。
- 参考 [Google 文档的模板副本](https://support.google.com/docs/answer/148833?hl=zh-MZ)与 [Adobe Express 的新建文件](https://helpx.adobe.com/express/web/brands-libraries-projects/create-projects-libraries/projects-create-files-brands.html)。

| 版式 | 预设参数 | 操作 |
| --- | --- | --- |
| 印象九宫格 | klein、audrey、trpg、office、chat、cat | 从模板新建每页四张。选中格子点素材换图，互拖保留格外配文。中间一格红字，可选任意图片铺满外围。 |
| 从夯到拉 | boss、cats | 卡片和配文一起拖动，空档也能接收。可改五个档名，最多放 24 张。 |
| 单图配字 | slow、monday、oops、wish | 上下分别配字，留空会给图片腾位置。 |
| 好友印象收集 | friends、pet | 两行六题。可清空图片，点选素材后跳到下一空格。「复制空表链接」仅把标题与六道题编码进 URL 片段，接收方各自在本地填写和导出，没有服务端汇总。 |
| 初见 VS 熟后 | before、roommate | 两列三组对比，列名、每幅图的配文均可改。 |
| 反应三连 | reply、payday | 三幅反应图配右侧文字。 |

## 图片类型与边界

每个公共素材在入库时必须指定一种类型。归档内的 `index.json` 是对象数组，每项含 `id`、`group`、`name` 和 `type`。构建和浏览器共用 [校验逻辑](../../apps/meme-maker/web/materials.js)。标题和配文为版式文字，独立于图内文字。

- `fixed` 共 884 张，不得携带改字区域。画布渲染时忽略这类图片的图内文字。
- `editable` 共 105 张，须提供 `slot`。其中 20 张「换字」用色块覆盖原句区域，46 张「加字」在透明区域绘制描边字幕，39 张使用 `position: "below"` 在图片下方留出台词区。x、y、w、h 是图片或台词区宽高的百分数，另有 original、fill、color。原句未变时直接使用原图，改写后最多显示两行。台词与图片一起移动，裁剪图片不会裁掉下方台词。导出使用同一套绘制逻辑。
- 本地导入一律为 `fixed`，不写入图库、浏览器持久存储或服务器，也不进入空表链接。仅为本页作品和撤销历史保留临时对象地址。持久草稿只记原位置需要重新选图和格外配文。刷新后原图片清空。

## 诡秘之主

[克莱恩的印象](https://issane.cn/apps/meme-maker/?template=klein)和[正义小姐的印象](https://issane.cn/apps/meme-maker/?template=audrey)排在跑团和打工人之前。第二页为群聊、养猫。台词是二创，点选图片后可改。居中的两张立绘使用 [克莱恩](https://lordofmysteries.wiki.gg/wiki/File:Klein_Moretti%28Black_Suit%29_Official_Crop.png)和[奥黛丽](https://lordofmysteries.wiki.gg/wiki/File:Audrey_Hall_Official_Crop.png)的上半身。

共用图库新增 87 张，合计 989 张、26 类。参考[抖音的礼帽克喵](https://www.douyin.com/video/7712819891544291811)、[腾讯视频动漫发布的克喵表情](https://www.sina.cn/news/detail/5213653827324480.html)和[社区反应图征集](https://www.reddit.com/r/LordofTheMysteries/comments/1l2gnz0/lotm_general_send_me_your_lotm_reaction_images/)。实际图片来自[堆糖](https://www.duitang.com/blog/?id=1478250825)、[诡秘表情图集](https://ecywang.com/pic/诡秘之主克莱恩表情包/)、[角色贴图](https://fullyst.com/en/stickers/Chibilotm)和角色资料页。未核到这批图的小红书原帖或单图使用次数，排序为人工选取。转载页不代表商业授权。

## 本轮评论区观察与补图

2026-12-18 查看公开评论。观察样本用于判断梗图用途和题材，没有采集评论者的身份或头像。平台可能要求登录。评论数是访问时页面所示总数，不代表逐条浏览量，也没有年龄或单图发送次数统计。

| 观察位置 | 看到的用法 |
| --- | --- |
| 小红书 [丢个抽象表情包](https://www.xiaohongshu.com/explore/6ad6def400000000260084e7) 和 [12 月互换帖](https://www.xiaohongshu.com/explore/6b0f696a000000000902217b) | 前者显示 697 条评论，出现加载圈猫、眯眼吐舌猫。后者有绿叶猫和暗光糊青蛙。保留无字、怼脸、低清反应图。 |
| 抖音 [拿你的表情包来换](https://www.douyin.com/video/7715822166633663465) | 12 月 6 日发布，页面显示 12 条评论。小黄恐龙、毛绒怼脸和带字幕的角色图都能单独当回复。 |
| 微博 [剧综表情包提名](https://m.weibo.cn/detail/5350976178619430) | 该帖显示 623 条评论。「青天大老爷」被接成想放假的愿望，转成「许愿」预设。 |
| 小红书 [和朋友互填印象](https://www.xiaohongshu.com/explore/6ab4b8b0000000001403b63c)、[初印象与现印象](https://www.xiaohongshu.com/explore/6aa7bfd00000000012025523) | 用作好友互填和双栏对照版式参考。 |

从微博在新浪的公开图帖和热梗表情包网选图，例如[小猫](https://www.sina.cn/news/detail/5372906536437198.html)、[奶蛙](https://www.sina.cn/news/detail/5375078180326759.html)、[毛绒](https://www.sina.cn/news/detail/5374248970362282.html)、[小牛](https://www.sina.cn/news/detail/5373904651551915.html)、[打工猴](https://biaoqing.5l5l.net/10510.html)。逐张检查 207 张候选缩略图，取 27 个页面中的 160 张，合计 902 张、25 个分类。新图指本轮新增，未按首发日期或热度排名。素材页可能为转载，未取得逐张商用授权。商业投放前需另行核对原作者和许可。

## 素材选择记录

2026-12-18 首次筛选，维护人为站点维护者。以近期公开传播数据决定优先题材，再从中文流通图片中选单张能说明反应、配文短、在手机上看得清的图。下载次数和内容播放量均不能推算单图发送次数或年龄分布。首屏精选是人工排序。

| 渠道 | 来源与使用方式 | 证据范围 |
| --- | --- | --- |
| 行业数据 | [千瓜的负鼠话题观察](https://www.qian-gua.com/information/detail/3352)、[新浪转载的传播案例](https://finance.sina.com.cn/wm/2026-06-01/doc-inhzxmek3808270.shtml) | 负鼠在小红书的话题热度超过 2 亿，职场、拒绝内耗等互动明显。选用「收到办不到」等 25 张。 |
| 行业数据 | [新榜 2026 年 8 月周榜](https://xd.newrank.cn/help/z/AB0CACCDBF31C283A6D001D28C49CB21)、[飞瓜的猫 meme 案例](https://bz.feigua.cn/Information/Detail/808) | 观察排行玩法、借猫代入日常故事的传播。飞瓜是历史样本。 |
| 社区素材 | [ChineseBQB](https://github.com/zhaoolee/ChineseBQB)、[下载包及计数](https://api.github.com/repos/zhaoolee/ChineseBQB/releases/tags/bqb-downloads) | 仓库说明开放图片及标注用于开发。下载时 010 猫、109 负鼠、015 熊猫头三个包累计分别为 722、665、474 次。未取得每张图的独立商业授权，尤其影视截图、人物及二创素材，商业投放前需逐张核对。 |
| 排除 | [圆头耄耋样板库](https://github.com/yr-96/meme-library/tree/main/examples/sample_lib)、[爱斗图](https://www.adoutu.com/) | 前者标注仅供演示和测试，后者首页的近期推荐含大量 2020 年内容。两处都未取图。 |

从 1,187 个初筛候选中按缩略图和配文排除重复、风险内容及难以独立阅读的画面，收录 742 张静态 JPEG。动图只保留静帧。18 类含猫猫 145 张、熊猫头 139 张、猫和老鼠 86 张、黄豆 71 张、武林外传 66 张、狗狗 47 张等。审核不涵盖每处画面小字。后续优先补充有原作者许可、在多个社区有近期复用证据的图片。新一轮选图时复查来源声明、下载包哈希和话题日期。

## 构建与维护

- 在 `apps/meme-maker/` 执行 `npm ci && npm test && npm run build`。构建使用系统 unzip。主站发布自动纳入独立应用。CSS、JS、图库均为相对路径，不热链外站。拖动参照 [Drag Drop Patterns](https://www.skills.sh/dragoon0x/everything-design-taste/drag-drop-patterns) 的浮动预览和落点高亮，使用 Pointer Events 和 requestAnimationFrame。
- [sources.json](../../apps/meme-maker/sources.json) 的 packs、files 记录首批素材的上游包、校验摘要和文件名。social 按 s 开头的编号记录本次补图的来源页、原图网址和原文件 SHA-256。处理后文件的哈希在 `library.zip` 内的 `checksums.txt`。线上图库随主站版本备份。
- 更新或下架时同步维护压缩包根层的 `<id>.jpg`、`index.json` 和校验文件，检查 `web/poster.js` 是否引用该编号。索引头部为全部诡秘之主素材，随后 66 条为其他精选。重新建包时只放这些文件，不保留旧条目。下架时同步检查线上静态目录是否残留旧图。
- 验收覆盖六种版式、模板直达及刷新、替换图片、图内换字、跨档移动、空表链接、撤销与 PNG 导出。导入个人图片不产生服务端文件。
