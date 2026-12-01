# 第三新东京市 · TOKYO-III Diorama

1995 年 TV 版第三新东京市的三维交互沙盘。用 Three.js 重建地表楼群、天井收放机关与地下 GeoFront 剖面，可以拖动旋转、逐栋收纳城市、切开岩层看地下的 NERV 本部。

**V0.6.1** · Three.js 0.187 · 纯前端静态页面，无后端

![城市全貌](preview/TOKYO-III_V06_full.png)

> 这是基于公开设定资料与动画画面制作的非官方同人作品，与 GAINAX / khara 无关。

---

## 特性

- **城市收放**：557 栋建筑分为 18 组可动街区，共约 19.7 万三角面；拖动进度条或在途中反向、暂停，收纳后楼群在天井下方形成垂直镜像。
- **地下空间**：弧形分层岩体包围的 GeoFront 空腔，含 NERV 金字塔本部、控制塔、地下湖、森林和交通线路；前半岩体可单独打开与合上。
- **逐栋逐窗点灯**：35,648 扇窗各有独立点亮时刻，升起约 17.5 秒后出现零星窗灯，约 38 秒全部亮起；点亮瞬间带光斑变化，之后保持稳定。
- **光照模式**：日景 / 夕照 / 夜景 / 联动。联动模式随城市升起由暖色过渡到暮色与夜色，收纳时随高度回退。
- **后处理**：GTAO 环境光遮蔽、UnrealBloom 泛光、FXAA 抗锯齿，全部在浏览器端实时计算。
- **交互**：全景 / 俯视 / 剖面三种机位，自动旋转 0–3 倍无级调速，左侧信息面板可一键收起，偏好存入 localStorage。
- **响应式与无障碍**：窄屏使用独立控制抽屉，按钮带 `aria` 状态，支持 `prefers-reduced-motion`，键盘快捷键齐全。

## 快速启动

成品 `dist/` 已随仓库提供，克隆后无需构建：

```bash
git clone https://github.com/laylaaaaa777xtyc-crypto/tokyo-iii-diorama.git
cd tokyo-iii-diorama
npm ci
npm start            # 自动打开 http://127.0.0.1:5174
```

macOS 也可以直接双击 `启动.command`。停止服务在终端窗口按 `Ctrl+C`。

> 必须通过本地服务查看，直接双击 `dist/index.html` 会因浏览器跨源策略加载不到 GLB。

端口被占用时：`TOKYO3_PORT=5175 node scripts/serve.mjs --open`

开发模式（Vite 热更新，改 `src/` 立即生效）：

```bash
npm run dev          # http://127.0.0.1:5174
```

## 操作

| 操作 | 方式 |
| --- | --- |
| 旋转 / 缩放 | 鼠标拖动 / 滚轮 |
| 城市收放 | 控制面板「收起城市」、底部快捷按钮、或空格 |
| 暂停升降 | 面板暂停键，或空格 |
| 机位切换 | 底部导航，或 `1` 全景 / `2` 俯视 / `3` 剖面 |
| 自动旋转 | `A`，或底部倍速按钮调 0–3 倍 |
| 复位场景 | `R` |

手动拖动约 1.5 秒后恢复自动旋转；切换机位会先暂停旋转。

## URL 参数

可以直接用链接进入某个状态，便于分享和截图：

| 参数 | 取值 | 说明 |
| --- | --- | --- |
| `view` | `overview` `top` `underground` | 初始机位 |
| `city` | `stored` | 以收纳完成状态进入 |
| `lighting` | `auto` `day` `sunset` `night` | 光照模式 |
| `demo` | `rise` | 进入后自动播放升起与渐亮（约 42 秒） |

示例：

- 初始留空：`/?view=underground&lighting=day`
- 镜像收纳：`/?view=underground&city=stored&lighting=day`
- 夜景剖面：`/?view=underground&city=stored&lighting=night`
- 完整演示：`/?demo=rise`

## 目录结构

```
.
├── index.html                 # 页面结构（Vite 入口）
├── src/
│   ├── main.js                # 视角、收放状态机、剖面开关、光照、交互
│   ├── city.js                # 城市、装甲层、地下景观、上下镜像
│   ├── geofront.js            # 弧形岩层、剖切面与岩体开合
│   ├── window-lights.js       # 点亮节奏与逐窗着色器
│   ├── night-effects.js       # 红灯光晕与楼边泛光
│   ├── lighting.js            # 光照关键帧
│   └── style.css
├── public/
│   ├── models/tokyo-iii.glb           # 完整几何、命名层级与收放动画
│   └── models/building-layout.json    # 557 栋建筑、街区、地标、屋顶红灯
├── dist/                      # 已构建成品（由 serve.mjs 提供）
├── preview/                   # 各版本结构图与灯光阶段图
├── qa/                        # 校验结果与模型哈希
├── scripts/                   # 导出、校验、本地静态服务
├── sources.json               # 结构依据与工具清单
└── THIRD_PARTY_NOTICES.txt    # 第三方许可证
```

## 重新生成

```bash
npm ci
npm run model      # 由 building-layout.json 导出 GLB
npm run check      # 模型与灯光校验，结果写入 qa/
npm run build      # 产出 dist/
```

修改窗灯贴图后，需要先用装有 Pillow 的 Python 运行 `scripts/create-window-texture.py`，再执行上面的流程。

## GLB 模型

`public/models/tokyo-iii.glb` 保留了完整几何、命名层级和 `CITY_RETRACT_AND_RETURN` 收放动画（72 个标准变换通道），可以在 Blender 或任意 glTF 查看器中打开。

模型默认展示打开的剖面：`GEOFRONT_removable_front_rock` 节点的缩放被设为 `0.0001`，把该节点的 XYZ 缩放恢复为 `1` 即可看到完整外壳。

网页端的盖板显隐、岩体淡入淡出和动态光照由查看器实现，GLB 中仅保留静态窗灯材质。

## 已知限制

- 这是艺术化沙盘，不是逐栋 1:1 复原；城市布局与地下纵向比例按展示需要调整过。
- 地形为程序生成，未使用真实 DEM 数据。
- 五条装甲分层只表示结构层次，不代表原作总层数；导轨与管线未宣称为完整官方工程图。
- Central Dogma 位于更深处，本版未展开。
- 收纳时的垂直镜像属于基于实体模型的展示选择，不是对原作工程的推论。
- 动态夜景由查看器实时计算，`preview/` 中的离线灯光图不用于判断实时窗灯与泛光表现。

## 依据与致谢

结构依据包括 1995 年 TV 版制作资料、TV DVD 随附手册、官方设定资料集及动画画面，逐条来源记录在 [`sources.json`](sources.json)。

技术上依赖 Three.js（含 OrbitControls、GTAOPass、UnrealBloomPass、FXAAShader）、glTF Transform 与 Vite，均为 MIT 协议，完整许可证见 [`THIRD_PARTY_NOTICES.txt`](THIRD_PARTY_NOTICES.txt)。

## 许可

**代码部分**（`src/`、`scripts/`、`index.html` 及配置文件）以 [MIT 许可证](LICENSE) 发布，可自由使用、修改、分发和商用，保留版权声明即可。

**素材部分**不受 MIT 覆盖：`public/models/`、`public/textures/`、`preview/` 与 `dist/` 中的模型、贴图和渲染图衍生自《新世纪福音战士》，底层权利归 GAINAX / khara 所有。复用这些素材请自行评估风险，本项目不授予任何相关权利。

## 版权声明

本项目是非官方、非商业的同人作品。《新世纪福音战士》及其角色、地名、设定归 GAINAX / khara 所有，本项目与权利方无任何关联，也未获其授权或认可。
