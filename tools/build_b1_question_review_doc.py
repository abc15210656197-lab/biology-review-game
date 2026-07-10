import json
import re
import zipfile
from datetime import date
from pathlib import Path

from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor


ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT / "题库审阅"
OUT_DOCX = OUT_DIR / "必修一-分子与细胞-概念辨析题审阅稿.docx"
QUESTIONS_JSON = ROOT / "bio-game-react" / "src" / "data" / "questions.json"

BLUE = RGBColor(31, 77, 120)
DARK_BLUE = RGBColor(11, 37, 69)
MUTED = RGBColor(88, 96, 105)
BLACK = RGBColor(0, 0, 0)
LIGHT_BLUE = "E8EEF5"
LIGHT_GRAY = "F4F6F9"


NEW_QUESTIONS = [
    {
        "section": "细胞的结构和功能",
        "difficulty": "挑战",
        "type": "单选",
        "stem": "关于细胞膜“控制物质进出细胞”的功能，下列理解最准确的是",
        "options": [
            "细胞膜能完全阻止对细胞有害的物质进入细胞",
            "细胞膜使细胞成为绝对封闭的系统，细胞不再与外界进行物质交换",
            "细胞膜对物质进出具有选择性，但这种控制作用是相对的",
            "只有大分子物质的进出受细胞膜控制，小分子物质不受控制",
        ],
        "answer": "C",
        "analysis": "C准确体现了教材边界：细胞膜能控制物质进出，但控制作用不是绝对的。A把“选择性控制”说成“完全阻止”，过度绝对；B否认细胞与外界交换，错误；D把控制对象限制为大分子，也不符合细胞膜对多类物质跨膜运输的调控作用。",
        "source": "基础知识填空《分子与细胞》P7；人教版必修1 第3章第1节",
    },
    {
        "section": "细胞的结构和功能",
        "difficulty": "挑战",
        "type": "单选",
        "stem": "下列关于细胞膜结构探索过程的说法，最能体现“证据逐步修正模型”的是",
        "options": [
            "只要发现细胞膜含脂质，就可以直接推出流动镶嵌模型",
            "暗-亮-暗三层结构说明细胞膜一定由三层蛋白质构成",
            "人鼠细胞融合实验支持细胞膜上的蛋白质具有一定流动性",
            "桑格和尼克森提出模型后，后续实验不再需要检验细胞膜结构",
        ],
        "answer": "C",
        "analysis": "C抓住了实验事实与模型修正之间的关系。A把早期脂质证据直接等同于最终模型，推理跨度过大；B误读电镜结构，暗-亮-暗并不是三层蛋白质；D否认科学模型需不断接受证据检验。",
        "source": "基础知识填空《分子与细胞》P8；人教版必修1 第3章第1节",
    },
    {
        "section": "细胞的结构和功能",
        "difficulty": "进阶",
        "type": "单选",
        "stem": "关于流动镶嵌模型，下列叙述正确的是",
        "options": [
            "磷脂双分子层构成细胞膜的基本支架",
            "细胞膜中的所有蛋白质都贯穿整个磷脂双分子层",
            "细胞膜具有流动性，因而不具有选择透过性",
            "糖被主要位于细胞膜内侧，参与细胞间信息交流",
        ],
        "answer": "A",
        "analysis": "A是模型的核心表述。B把膜蛋白位置绝对化，膜蛋白可镶、嵌、贯穿；C混淆结构特点与功能特点，流动性并不否定选择透过性；D糖被主要位于细胞膜外表面，与识别和信息交流有关。",
        "source": "基础知识填空《分子与细胞》P8；人教版必修1 第3章第1节",
    },
    {
        "section": "细胞的结构和功能",
        "difficulty": "挑战",
        "type": "单选",
        "stem": "某分泌蛋白从合成到分泌到细胞外，相关结构参与顺序最合理的是",
        "options": [
            "核糖体、内质网、高尔基体、细胞膜",
            "高尔基体、核糖体、内质网、细胞膜",
            "核糖体、高尔基体、内质网、细胞膜",
            "内质网、核糖体、细胞核、细胞膜",
        ],
        "answer": "A",
        "analysis": "分泌蛋白通常先在核糖体合成肽链，经内质网加工运输，再经高尔基体进一步加工、分类和包装，最后通过囊泡与细胞膜融合分泌。B、C颠倒了内质网和高尔基体的前后关系；D把细胞核放入分泌路径，不符合分泌蛋白运输过程。",
        "source": "基础知识填空《分子与细胞》P10；人教版必修1 第3章第2节",
    },
    {
        "section": "细胞的结构和功能",
        "difficulty": "进阶",
        "type": "单选",
        "stem": "关于生物膜系统，下列说法正确的是",
        "options": [
            "原核细胞没有细胞器膜，因此没有任何膜结构",
            "生物膜系统包括细胞膜、核膜以及各种细胞器膜",
            "核糖体是蛋白质合成场所，所以属于生物膜系统",
            "所有细胞器都由膜包被，因此都属于生物膜系统",
        ],
        "answer": "B",
        "analysis": "B符合教材对生物膜系统的界定。A错在忽略原核细胞仍有细胞膜；C核糖体无膜，不属于生物膜系统；D“所有细胞器都有膜”本身不成立，如核糖体、中心体无膜。",
        "source": "基础知识填空《分子与细胞》P11；人教版必修1 第3章第2节",
    },
    {
        "section": "细胞的结构和功能",
        "difficulty": "挑战",
        "type": "单选",
        "stem": "关于细胞核功能的理解，下列叙述最恰当的是",
        "options": [
            "细胞核是细胞代谢的唯一场所",
            "细胞核是遗传信息库，是细胞代谢和遗传的控制中心",
            "细胞核中的核仁是 DNA 复制的主要场所",
            "有核孔说明大分子可自由进出细胞核，不存在选择性",
        ],
        "answer": "B",
        "analysis": "B准确概括了细胞核的功能。A把细胞代谢场所绝对化，细胞质和细胞器中也有大量代谢活动；C核仁主要与某种 RNA 合成和核糖体形成有关；D核孔实现核质之间物质交换和信息交流，但仍具有选择性。",
        "source": "基础知识填空《分子与细胞》P12；人教版必修1 第3章第3节",
    },
    {
        "section": "细胞的物质输入和输出",
        "difficulty": "挑战",
        "type": "单选",
        "stem": "一个成熟植物细胞能发生质壁分离，必须具备的关键条件不包括",
        "options": [
            "具有原生质层",
            "细胞液浓度低于外界溶液浓度",
            "细胞壁伸缩性小于原生质层",
            "细胞膜对所有溶质都完全不透",
        ],
        "answer": "D",
        "analysis": "质壁分离的关键是成熟植物细胞具有大液泡和原生质层，外界溶液浓度较高，且细胞壁伸缩性小于原生质层。D说“对所有溶质都完全不透”过度绝对，不是质壁分离成立的必要表述。",
        "source": "基础知识填空《分子与细胞》P14-P15；人教版必修1 第4章",
    },
    {
        "section": "细胞的物质输入和输出",
        "difficulty": "进阶",
        "type": "单选",
        "stem": "下列关于自由扩散和协助扩散的比较，正确的是",
        "options": [
            "二者都需要消耗 ATP",
            "二者都顺浓度梯度运输，但协助扩散需要转运蛋白",
            "自由扩散需要载体蛋白，协助扩散不需要膜蛋白",
            "只要顺浓度梯度运输，就一定是自由扩散",
        ],
        "answer": "B",
        "analysis": "自由扩散和协助扩散都属于被动运输，不消耗 ATP，且都顺浓度梯度。区别在于协助扩散需要转运蛋白。A把被动运输说成耗能过程；C正好说反；D忽略协助扩散也顺浓度梯度。",
        "source": "基础知识填空《分子与细胞》P16；人教版必修1 第4章",
    },
    {
        "section": "细胞的物质输入和输出",
        "difficulty": "挑战",
        "type": "单选",
        "stem": "下列最能区分主动运输和协助扩散的是",
        "options": [
            "是否需要膜蛋白参与",
            "是否跨越细胞膜",
            "是否能逆浓度梯度运输并消耗能量",
            "运输对象是否一定是小分子物质",
        ],
        "answer": "C",
        "analysis": "主动运输可逆浓度梯度运输，通常需要能量和载体蛋白；协助扩散顺浓度梯度，不消耗 ATP。A不能区分，因为二者都可能需要膜蛋白；B也不能区分；D不是教材划分主动运输与协助扩散的核心标准。",
        "source": "基础知识填空《分子与细胞》P17；人教版必修1 第4章",
    },
    {
        "section": "细胞的物质输入和输出",
        "difficulty": "进阶",
        "type": "判断",
        "stem": "胞吞和胞吐依赖膜的流动性，通常不需要转运蛋白直接搬运被运输物质。",
        "options": ["正确", "错误"],
        "answer": "A",
        "analysis": "该说法正确。胞吞、胞吐通过膜的变形和囊泡形成或融合完成，体现膜的流动性；它们与通道蛋白、载体蛋白介导的小分子跨膜运输不同。",
        "source": "基础知识填空《分子与细胞》P17；人教版必修1 第4章",
    },
    {
        "section": "细胞的物质输入和输出",
        "difficulty": "挑战",
        "type": "单选",
        "stem": "将哺乳动物成熟红细胞分别置于清水、0.9%NaCl 溶液和高浓度 NaCl 溶液中，下列推断正确的是",
        "options": [
            "清水中红细胞失水皱缩",
            "0.9%NaCl 溶液中红细胞形态基本维持正常",
            "高浓度 NaCl 溶液中红细胞吸水涨破",
            "三种溶液中红细胞形态都不变，因为其没有细胞壁",
        ],
        "answer": "B",
        "analysis": "0.9%NaCl 溶液能维持动物细胞正常形态。清水中红细胞吸水，可能涨破；高浓度 NaCl 溶液中红细胞失水皱缩；没有细胞壁不等于渗透作用不发生。",
        "source": "基础知识填空《分子与细胞》P14；人教版必修1 第4章",
    },
    {
        "section": "酶和 ATP",
        "difficulty": "挑战",
        "type": "单选",
        "stem": "关于酶的本质和作用机理，下列叙述正确的是",
        "options": [
            "酶为化学反应提供能量，因此能显著提高反应速率",
            "酶通过降低化学反应的活化能来提高反应速率",
            "酶在反应前后结构和性质绝对不会发生任何变化",
            "所有酶的化学本质都是蛋白质",
        ],
        "answer": "B",
        "analysis": "酶的核心作用是降低活化能。A错在“提供能量”；C把“反应前后数量和性质基本不变”绝对化；D忽略少数 RNA 也具有催化功能。",
        "source": "基础知识填空《分子与细胞》P18；人教版必修1 第5章第1节",
    },
    {
        "section": "酶和 ATP",
        "difficulty": "进阶",
        "type": "单选",
        "stem": "在探究温度对酶活性影响的实验中，下列设计最合理的是",
        "options": [
            "用过氧化氢酶和 H2O2 作材料，因为 H2O2 在高温下稳定",
            "设置不同温度处理，并保持 pH、底物浓度、酶量等条件一致",
            "只设置低温和高温两组，就能确定最适温度",
            "实验中温度既是自变量也是因变量",
        ],
        "answer": "B",
        "analysis": "探究温度影响时，温度是自变量，酶活性相关指标是因变量，其余条件应相同。A忽略 H2O2 在高温下易分解，可能干扰实验；C不能确定最适温度；D混淆自变量和因变量。",
        "source": "基础知识填空《分子与细胞》P18-P19；人教版必修1 第5章第1节",
    },
    {
        "section": "酶和 ATP",
        "difficulty": "挑战",
        "type": "单选",
        "stem": "关于 ATP 与细胞内能量供应，下列说法正确的是",
        "options": [
            "ATP 是细胞内主要储能物质，能长期大量储存能量",
            "ATP 水解释放的能量可直接用于许多生命活动",
            "ATP 中的 A 代表腺嘌呤，T 代表三个高能磷酸键",
            "ATP 与 ADP 的相互转化在细胞内很少发生",
        ],
        "answer": "B",
        "analysis": "ATP 是细胞内直接能源物质，释放的能量可直接用于主动运输、肌肉收缩等生命活动。A混淆了直接能源物质与储能物质；C中 A 代表腺苷，ATP含两个特殊化学键；D与 ATP 快速转化、动态平衡相矛盾。",
        "source": "基础知识填空《分子与细胞》P20；人教版必修1 第5章第2节",
    },
    {
        "section": "酶和 ATP",
        "difficulty": "进阶",
        "type": "判断",
        "stem": "细胞中 ATP 和 ADP 的相互转化是可逆反应，因为二者的物质和能量变化完全相同。",
        "options": ["正确", "错误"],
        "answer": "B",
        "analysis": "该说法错误。ATP 与 ADP 可以相互转化，但水解和合成所需酶、能量来源和能量去向并不完全相同，不能简单理解为同一反应的完全可逆。",
        "source": "基础知识填空《分子与细胞》P20；人教版必修1 第5章第2节",
    },
    {
        "section": "酶和 ATP",
        "difficulty": "挑战",
        "type": "单选",
        "stem": "下列关于酶专一性的理解，正确的是",
        "options": [
            "一种酶只能催化一种底物发生反应，不能催化同类物质",
            "酶的专一性与酶分子特定空间结构有关",
            "只要 pH 和温度适宜，不同酶都能催化同一反应",
            "酶具有高效性，因此没有专一性限制",
        ],
        "answer": "B",
        "analysis": "酶的专一性与其活性部位和空间结构有关。A表述过窄，一些酶可作用于一类底物；C否认酶与底物匹配关系；D把高效性和专一性对立起来，错误。",
        "source": "基础知识填空《分子与细胞》P18；人教版必修1 第5章第1节",
    },
    {
        "section": "细胞呼吸",
        "difficulty": "挑战",
        "type": "单选",
        "stem": "关于有氧呼吸三个阶段的物质和场所，下列叙述正确的是",
        "options": [
            "葡萄糖在线粒体基质中直接彻底分解为 CO2 和 H2O",
            "有氧呼吸第一阶段发生在细胞质基质，第三阶段发生在线粒体内膜",
            "有氧呼吸第二阶段产生大量 ATP，是释放能量最多的阶段",
            "水只作为有氧呼吸产物，不参与任何阶段反应",
        ],
        "answer": "B",
        "analysis": "有氧呼吸第一阶段在细胞质基质中进行，第三阶段在线粒体内膜上进行并产生大量 ATP。A忽略第一阶段场所和逐步分解过程；C大量 ATP 主要来自第三阶段；D水既可作为产物，也参与第二阶段反应。",
        "source": "基础知识填空《分子与细胞》P22-P23；人教版必修1 第5章第3节",
    },
    {
        "section": "细胞呼吸",
        "difficulty": "进阶",
        "type": "单选",
        "stem": "酵母菌在无氧条件下进行酒精发酵时，产生的主要产物是",
        "options": [
            "乳酸和 ATP",
            "酒精、CO2 和少量 ATP",
            "CO2、H2O 和大量 ATP",
            "丙酮酸、O2 和少量 ATP",
        ],
        "answer": "B",
        "analysis": "酵母菌无氧呼吸可产生酒精和 CO2，并释放少量能量形成少量 ATP。A是乳酸发酵结果；C是有氧呼吸总产物和能量特点；D中 O2 不是无氧呼吸产物。",
        "source": "基础知识填空《分子与细胞》P24；人教版必修1 第5章第3节",
    },
    {
        "section": "细胞呼吸",
        "difficulty": "挑战",
        "type": "单选",
        "stem": "某植物组织细胞呼吸过程中 O2 吸收量小于 CO2 释放量，最合理的判断是",
        "options": [
            "只进行有氧呼吸",
            "只进行产生乳酸的无氧呼吸",
            "可能同时进行有氧呼吸和产生酒精、CO2 的无氧呼吸",
            "细胞呼吸已经完全停止",
        ],
        "answer": "C",
        "analysis": "有氧呼吸通常 O2 吸收量等于 CO2 释放量；若 CO2 释放量大于 O2 吸收量，说明除有氧呼吸外，还可能有产生酒精和 CO2 的无氧呼吸。乳酸发酵不释放 CO2，不能解释 CO2 额外增加。",
        "source": "基础知识填空《分子与细胞》P24-P25；人教版必修1 第5章第3节",
    },
    {
        "section": "细胞呼吸",
        "difficulty": "进阶",
        "type": "判断",
        "stem": "破伤风杆菌适宜在较深伤口中大量繁殖，与其只能进行无氧呼吸有关。",
        "options": ["正确", "错误"],
        "answer": "A",
        "analysis": "该说法正确。较深伤口氧气供应不足，有利于厌氧型破伤风杆菌繁殖；这也是深伤口处理需要格外重视的原因之一。",
        "source": "基础知识填空《分子与细胞》P24；人教版必修1 第5章第3节",
    },
    {
        "section": "细胞呼吸",
        "difficulty": "挑战",
        "type": "单选",
        "stem": "关于细胞呼吸与能量释放，下列叙述正确的是",
        "options": [
            "无氧呼吸不释放能量，只产生代谢产物",
            "有氧呼吸释放的能量全部储存在 ATP 中",
            "有氧呼吸逐步释放能量，有利于细胞利用和减少能量浪费",
            "细胞呼吸只发生在线粒体中",
        ],
        "answer": "C",
        "analysis": "有氧呼吸通过多阶段逐步释放能量，部分储存在 ATP 中，部分以热能散失。A错在无氧呼吸也释放少量能量；B错在“全部”；D忽略细胞质基质中的呼吸阶段以及原核细胞无线粒体也能进行呼吸。",
        "source": "基础知识填空《分子与细胞》P22-P24；人教版必修1 第5章第3节",
    },
    {
        "section": "光合作用",
        "difficulty": "挑战",
        "type": "单选",
        "stem": "绿叶中色素提取和分离实验中，滤液细线不能触及层析液的主要原因是",
        "options": [
            "防止滤纸条被层析液润湿",
            "防止色素直接溶于层析液而不能在滤纸上分离",
            "防止层析液挥发过快",
            "防止叶绿素被 CaCO3 破坏",
        ],
        "answer": "B",
        "analysis": "若滤液细线浸入层析液，色素会直接溶入层析液，难以随层析液在滤纸上扩散分离。A不是关键原因；C与画线位置关系不大；D中 CaCO3 的作用是防止叶绿素被破坏，不是破坏叶绿素。",
        "source": "基础知识填空《分子与细胞》P25-P26；人教版必修1 第5章第4节",
    },
    {
        "section": "光合作用",
        "difficulty": "进阶",
        "type": "单选",
        "stem": "纸层析分离绿叶中色素时，通常扩散最快、位于最上方的色素是",
        "options": ["叶绿素 a", "叶绿素 b", "胡萝卜素", "叶黄素"],
        "answer": "C",
        "analysis": "胡萝卜素在层析液中的溶解度最高，扩散最快，通常位于滤纸条最上方。叶绿素 b 溶解度最低，扩散最慢；叶绿素 a、叶黄素居中。",
        "source": "基础知识填空《分子与细胞》P25-P26；人教版必修1 第5章第4节",
    },
    {
        "section": "光合作用",
        "difficulty": "挑战",
        "type": "单选",
        "stem": "关于光反应和暗反应的关系，下列叙述正确的是",
        "options": [
            "光反应只提供 O2，与暗反应没有物质联系",
            "暗反应必须在黑暗条件下才能进行",
            "光反应为暗反应提供 ATP 和 NADPH，暗反应为光反应提供 ADP、Pi 和 NADP+",
            "暗反应直接利用光能将 CO2 分解为有机物",
        ],
        "answer": "C",
        "analysis": "C准确描述了两阶段之间的物质和能量联系。A割裂两阶段；B误解“暗反应”，其不直接需要光但并非只能在黑暗中进行；D把光能利用和 CO2 固定、还原过程混淆。",
        "source": "基础知识填空《分子与细胞》P27；人教版必修1 第5章第4节",
    },
    {
        "section": "光合作用",
        "difficulty": "进阶",
        "type": "判断",
        "stem": "叶绿体中色素和与光合作用有关的酶都只分布在类囊体薄膜上。",
        "options": ["正确", "错误"],
        "answer": "B",
        "analysis": "该说法错误。光合色素分布在类囊体薄膜上；与光合作用有关的酶既可分布在类囊体薄膜上，也可分布在叶绿体基质中，如暗反应相关酶。",
        "source": "基础知识填空《分子与细胞》P26-P27；人教版必修1 第5章第4节",
    },
    {
        "section": "光合作用",
        "difficulty": "挑战",
        "type": "单选",
        "stem": "突然停止 CO2 供应而光照等条件不变，短时间内叶绿体中 C3 和 C5 含量变化最可能是",
        "options": [
            "C3 增加，C5 减少",
            "C3 减少，C5 增加",
            "C3 和 C5 都增加",
            "C3 和 C5 都减少",
        ],
        "answer": "B",
        "analysis": "CO2 供应停止后，CO2 固定减弱，C5 消耗减少；已有 C3 继续被还原，因此短时间内 C3 减少、C5 增加。该题考查暗反应物质转化关系，而不是死记结论。",
        "source": "基础知识填空《分子与细胞》P27；人教版必修1 第5章第4节",
    },
    {
        "section": "细胞增殖",
        "difficulty": "挑战",
        "type": "单选",
        "stem": "关于细胞周期，下列叙述正确的是",
        "options": [
            "所有细胞都有细胞周期",
            "连续分裂的细胞才具有细胞周期",
            "分裂期在前，分裂间期在后",
            "细胞周期中分裂期通常比间期长",
        ],
        "answer": "B",
        "analysis": "只有连续分裂的细胞才具有细胞周期。高度分化的细胞通常没有细胞周期；细胞周期包括分裂间期和分裂期，间期在前且通常用时更长。",
        "source": "基础知识填空《分子与细胞》P28；人教版必修1 第6章",
    },
    {
        "section": "细胞增殖",
        "difficulty": "挑战",
        "type": "单选",
        "stem": "有丝分裂中染色体数目加倍发生在",
        "options": ["间期 DNA 复制时", "前期染色质变成染色体时", "中期染色体排列在赤道板时", "后期着丝点分裂时"],
        "answer": "D",
        "analysis": "染色体数目以着丝粒数目为依据。后期着丝点分裂，姐妹染色单体分开成为两条子染色体，染色体数目加倍。间期 DNA 复制使核 DNA 数量加倍，但染色体数目不加倍。",
        "source": "基础知识填空《分子与细胞》P28-P30；人教版必修1 第6章",
    },
    {
        "section": "细胞增殖",
        "difficulty": "进阶",
        "type": "判断",
        "stem": "赤道板和细胞板都是细胞中真实存在的结构。",
        "options": ["正确", "错误"],
        "answer": "B",
        "analysis": "该说法错误。赤道板是描述细胞中央位置的假想平面，不是真实结构；细胞板是在植物细胞有丝分裂末期出现并逐渐形成新细胞壁的结构。",
        "source": "基础知识填空《分子与细胞》P28-P30；人教版必修1 第6章",
    },
    {
        "section": "细胞增殖",
        "difficulty": "挑战",
        "type": "单选",
        "stem": "观察根尖分生组织细胞有丝分裂实验中，视野里不能看到某个细胞连续完成分裂过程的主要原因是",
        "options": [
            "显微镜放大倍数不够",
            "解离过程中细胞已被杀死",
            "染色体只在中期出现",
            "分生区细胞没有细胞周期",
        ],
        "answer": "B",
        "analysis": "装片制作中的解离会杀死细胞，因此观察到的是固定在不同分裂时期的细胞，而不是同一细胞的动态连续变化。A不是主要原因；染色体在前期形成、末期消失；分生区细胞具有细胞周期。",
        "source": "基础知识填空《分子与细胞》P30-P31；人教版必修1 第6章",
    },
    {
        "section": "细胞分化、衰老和死亡",
        "difficulty": "挑战",
        "type": "单选",
        "stem": "关于细胞分化，下列理解正确的是",
        "options": [
            "细胞分化的实质是遗传物质发生稳定改变",
            "细胞分化使细胞数目增多，是个体生长的唯一原因",
            "细胞分化的实质是基因的选择性表达",
            "细胞分化只发生在胚胎发育早期，成年个体不再发生",
        ],
        "answer": "C",
        "analysis": "细胞分化的实质是基因选择性表达，遗传物质一般不变。A把表达差异误认为遗传物质改变；B混淆细胞分裂和细胞分化；D忽略分化贯穿生命进程，只是胚胎期达到最大限度。",
        "source": "基础知识填空《分子与细胞》P31；人教版必修1 第6章",
    },
    {
        "section": "细胞分化、衰老和死亡",
        "difficulty": "进阶",
        "type": "单选",
        "stem": "关于细胞全能性的判断，下列说法最准确的是",
        "options": [
            "只要细胞含有全套遗传信息，就一定能在体内自然发育成完整个体",
            "植物组织培养获得完整植株可体现植物细胞具有全能性",
            "动物体细胞全能性一定高于植物体细胞",
            "细胞分化程度越高，全能性通常越高",
        ],
        "answer": "B",
        "analysis": "植物组织培养从离体细胞或组织获得完整植株，是体现植物细胞全能性的典型实例。A忽略全能性表达需要适宜条件；C与教材比较相反；D一般情况下分化程度越高，全能性相对越低。",
        "source": "基础知识填空《分子与细胞》P31-P32；人教版必修1 第6章",
    },
    {
        "section": "细胞分化、衰老和死亡",
        "difficulty": "挑战",
        "type": "单选",
        "stem": "关于细胞衰老特征，下列叙述不合理的是",
        "options": [
            "细胞内水分减少，细胞体积变小",
            "多种酶活性降低，代谢减慢",
            "细胞核体积变大，染色质收缩、染色加深",
            "衰老细胞膜通透性不变，物质运输功能增强",
        ],
        "answer": "D",
        "analysis": "衰老细胞膜通透性改变，物质运输功能降低。A、B、C均符合教材对细胞衰老特征的概括；D同时错在“不变”和“增强”。",
        "source": "基础知识填空《分子与细胞》P32；人教版必修1 第6章",
    },
    {
        "section": "细胞分化、衰老和死亡",
        "difficulty": "挑战",
        "type": "单选",
        "stem": "下列关于细胞凋亡、细胞坏死和细胞自噬的辨析，正确的是",
        "options": [
            "细胞凋亡是不受基因控制的被动死亡",
            "细胞坏死通常是由不利因素导致的细胞损伤和死亡",
            "细胞自噬只会加速细胞死亡，对细胞稳态没有积极意义",
            "细胞凋亡对多细胞生物体正常发育没有作用",
        ],
        "answer": "B",
        "analysis": "细胞坏死是在不利因素影响下发生的细胞损伤和死亡。A把凋亡说成被动死亡，错误；C忽略细胞自噬可清除受损结构、维持细胞内部环境稳定；D否认凋亡在个体发育和稳态维持中的作用。",
        "source": "基础知识填空《分子与细胞》P33；人教版必修1 第6章",
    },
]


def set_font(run, size=None, color=BLACK, bold=None, italic=None):
    run.font.name = "Calibri"
    run._element.rPr.rFonts.set(qn("w:eastAsia"), "Microsoft YaHei")
    run._element.rPr.rFonts.set(qn("w:ascii"), "Calibri")
    run._element.rPr.rFonts.set(qn("w:hAnsi"), "Calibri")
    if size is not None:
        run.font.size = Pt(size)
    if color is not None:
        run.font.color.rgb = color
    if bold is not None:
        run.bold = bold
    if italic is not None:
        run.italic = italic


def set_paragraph_spacing(paragraph, before=0, after=6, line=1.15):
    paragraph.paragraph_format.space_before = Pt(before)
    paragraph.paragraph_format.space_after = Pt(after)
    paragraph.paragraph_format.line_spacing = line


def set_cell_shading(cell, fill):
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = tc_pr.find(qn("w:shd"))
    if shd is None:
        shd = OxmlElement("w:shd")
        tc_pr.append(shd)
    shd.set(qn("w:fill"), fill)


def set_cell_margins(cell, top=80, start=120, bottom=80, end=120):
    tc = cell._tc
    tc_pr = tc.get_or_add_tcPr()
    tc_mar = tc_pr.first_child_found_in("w:tcMar")
    if tc_mar is None:
        tc_mar = OxmlElement("w:tcMar")
        tc_pr.append(tc_mar)
    for m, v in {"top": top, "start": start, "bottom": bottom, "end": end}.items():
        node = tc_mar.find(qn(f"w:{m}"))
        if node is None:
            node = OxmlElement(f"w:{m}")
            tc_mar.append(node)
        node.set(qn("w:w"), str(v))
        node.set(qn("w:type"), "dxa")


def set_table_width(table, widths):
    for row in table.rows:
        for cell, width in zip(row.cells, widths):
            cell.width = Inches(width)
            set_cell_margins(cell)


def add_text(paragraph, text, size=10.5, color=BLACK, bold=False, italic=False):
    run = paragraph.add_run(text)
    set_font(run, size=size, color=color, bold=bold, italic=italic)
    return run


def add_heading(doc, text, level=1):
    p = doc.add_paragraph()
    if level == 1:
        set_paragraph_spacing(p, before=18, after=10, line=1.2)
        add_text(p, text, size=16, color=BLUE, bold=True)
    elif level == 2:
        set_paragraph_spacing(p, before=14, after=7, line=1.2)
        add_text(p, text, size=13, color=BLUE, bold=True)
    else:
        set_paragraph_spacing(p, before=10, after=5, line=1.2)
        add_text(p, text, size=12, color=DARK_BLUE, bold=True)
    return p


def clean_text(value):
    value = str(value or "")
    value = value.replace("✅", "正确项:")
    value = value.replace("❌", "误区:")
    value = value.replace("　　", "")
    value = re.sub(r"\s+\n", "\n", value)
    return value.strip()


def existing_questions():
    raw = json.loads(QUESTIONS_JSON.read_text(encoding="utf-8"))
    result = []
    for item in raw:
        options = item["options"]
        answer_letter = chr(ord("A") + options.index(item["answer"]))
        result.append(
            {
                "section": "已有游戏题库",
                "origin": "已入库",
                "difficulty": {"easy": "基础", "medium": "进阶", "hard": "挑战"}.get(item["difficulty"], item["difficulty"]),
                "type": "判断" if item["type"] == "true_false" else "单选",
                "stem": clean_text(item["question"]),
                "options": [clean_text(option) for option in options],
                "answer": answer_letter,
                "analysis": clean_text(item["explanation"]),
                "source": clean_text(item["source"]),
                "tags": item.get("tags", []),
            }
        )
    return result


def add_overview_table(doc, rows):
    table = doc.add_table(rows=1, cols=4)
    table.style = "Table Grid"
    headers = ["部分", "题量", "定位", "老师审核"]
    for i, text in enumerate(headers):
        cell = table.rows[0].cells[i]
        set_cell_shading(cell, LIGHT_BLUE)
        p = cell.paragraphs[0]
        add_text(p, text, size=10, color=DARK_BLUE, bold=True)
    for row in rows:
        cells = table.add_row().cells
        for i, value in enumerate(row):
            p = cells[i].paragraphs[0]
            add_text(p, str(value), size=9.5)
    set_table_width(table, [1.55, 0.75, 3.45, 0.75])
    doc.add_paragraph()


def add_question(doc, number, q):
    p = doc.add_paragraph()
    set_paragraph_spacing(p, before=6, after=3, line=1.15)
    add_text(p, f"{number}. [{q['type']} | {q['difficulty']}] ", size=10.8, color=DARK_BLUE, bold=True)
    add_text(p, q["stem"], size=10.8, color=BLACK, bold=True)

    for idx, option in enumerate(q["options"]):
        op = doc.add_paragraph()
        set_paragraph_spacing(op, before=0, after=2, line=1.12)
        op.paragraph_format.left_indent = Inches(0.2)
        letter = chr(ord("A") + idx)
        add_text(op, f"{letter}. {option}", size=10.2)

    ans = doc.add_paragraph()
    set_paragraph_spacing(ans, before=1, after=2, line=1.12)
    ans.paragraph_format.left_indent = Inches(0.2)
    add_text(ans, f"答案: {q['answer']}", size=10.2, color=DARK_BLUE, bold=True)

    ana = doc.add_paragraph()
    set_paragraph_spacing(ana, before=0, after=2, line=1.12)
    ana.paragraph_format.left_indent = Inches(0.2)
    add_text(ana, f"解析: {clean_text(q['analysis'])}", size=9.8)

    meta = doc.add_paragraph()
    set_paragraph_spacing(meta, before=0, after=6, line=1.08)
    meta.paragraph_format.left_indent = Inches(0.2)
    tags = "、".join(q.get("tags", []))
    suffix = f" | 标签: {tags}" if tags else ""
    add_text(meta, f"来源: {q['source']}{suffix} | 审核: □ 通过  □ 修改  □ 删除", size=9, color=MUTED)


def add_callout(doc, text):
    table = doc.add_table(rows=1, cols=1)
    table.style = "Table Grid"
    cell = table.rows[0].cells[0]
    set_cell_shading(cell, LIGHT_GRAY)
    set_cell_margins(cell, top=120, bottom=120, start=160, end=160)
    p = cell.paragraphs[0]
    set_paragraph_spacing(p, before=0, after=0, line=1.15)
    add_text(p, text, size=10, color=DARK_BLUE, bold=True)
    set_table_width(table, [6.5])
    doc.add_paragraph()


def build_doc():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    doc = Document()
    section = doc.sections[0]
    section.top_margin = Inches(1.0)
    section.bottom_margin = Inches(1.0)
    section.left_margin = Inches(1.0)
    section.right_margin = Inches(1.0)

    styles = doc.styles
    normal = styles["Normal"]
    normal.font.name = "Calibri"
    normal._element.rPr.rFonts.set(qn("w:eastAsia"), "Microsoft YaHei")
    normal.font.size = Pt(10.5)
    normal.font.color.rgb = BLACK

    header = section.header.paragraphs[0]
    header.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    add_text(header, "必修一题目审阅稿 | 分子与细胞", size=9, color=MUTED)

    footer = section.footer.paragraphs[0]
    footer.alignment = WD_ALIGN_PARAGRAPH.CENTER
    add_text(footer, "题目均为草稿,需老师终审。", size=9, color=MUTED)

    title = doc.add_paragraph()
    set_paragraph_spacing(title, before=8, after=3, line=1.1)
    add_text(title, "必修一《分子与细胞》概念辨析题审阅稿", size=22, color=BLACK, bold=True)

    subtitle = doc.add_paragraph()
    set_paragraph_spacing(subtitle, before=0, after=12, line=1.15)
    add_text(
        subtitle,
        f"第一阶段 | 结合“基础知识填空-全5册”与现有游戏题库 | {date.today().isoformat()}",
        size=10.5,
        color=MUTED,
    )

    all_questions = existing_questions() + NEW_QUESTIONS
    add_callout(
        doc,
        f"本稿共 {len(all_questions)} 题:包含现有游戏题库 30 题,并新增 {len(NEW_QUESTIONS)} 道偏难概念辨析题。"
        "所有题目均为 AI 草稿,用于老师先审阅;本稿不使用红色文字。"
    )

    add_heading(doc, "一、审阅说明", 1)
    notes = [
        "题目目标:偏向概念辨析、易混点识别、教材表述边界,避免只考机械背诵。",
        "题型范围:以单选和判断为主,便于后续进入游戏题库。",
        "审核建议:老师可重点看“答案是否唯一”“是否超纲”“解析是否适合学生理解”。",
        "后续节奏:本阶段先做必修一;确认风格后再继续必修二、选择性必修等模块。",
    ]
    for note in notes:
        p = doc.add_paragraph()
        set_paragraph_spacing(p, before=0, after=4, line=1.15)
        add_text(p, note, size=10.3)

    add_heading(doc, "二、题量结构", 1)
    overview = [
        ["已有游戏题库", "30", "前两章已入库题目,一并纳入审阅", "□"],
        ["细胞的结构和功能", "6", "细胞膜、细胞器、生物膜系统、细胞核", "□"],
        ["细胞的物质输入和输出", "5", "渗透、质壁分离、被动运输、主动运输、胞吞胞吐", "□"],
        ["酶和 ATP", "5", "酶的机理、实验变量、ATP 与 ADP 转化", "□"],
        ["细胞呼吸", "5", "有氧/无氧呼吸、呼吸方式判断、能量释放", "□"],
        ["光合作用", "5", "色素实验、光反应与暗反应、C3/C5 变化", "□"],
        ["细胞增殖", "4", "细胞周期、有丝分裂、观察实验", "□"],
        ["细胞分化、衰老和死亡", "4", "分化、全能性、衰老、凋亡/坏死/自噬", "□"],
    ]
    add_overview_table(doc, overview)

    add_heading(doc, "三、题目清单", 1)
    number = 1
    current_section = None
    for q in all_questions:
        if q["section"] != current_section:
            current_section = q["section"]
            add_heading(doc, current_section, 2)
        add_question(doc, number, q)
        number += 1

    doc.save(OUT_DOCX)
    return OUT_DOCX


def assert_no_red(docx_path):
    red_values = {"FF0000", "C00000", "9B1C1C", "DC2626", "B91C1C"}
    with zipfile.ZipFile(docx_path) as zf:
        for name in zf.namelist():
            if not name.endswith(".xml"):
                continue
            text = zf.read(name).decode("utf-8", errors="ignore").upper()
            for value in red_values:
                if value in text:
                    raise RuntimeError(f"发现疑似红色字体配置 {value}: {name}")


if __name__ == "__main__":
    path = build_doc()
    assert_no_red(path)
    print(path)
