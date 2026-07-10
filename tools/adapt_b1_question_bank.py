import ast
import json
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "bio-game-react" / "src" / "data"
REVIEW_SCRIPT = ROOT / "tools" / "build_b1_question_review_doc.py"


CHAPTERS = [
    {
        "id": "approach_cell",
        "title": "走近细胞",
        "description": "细胞学说、细胞是生命活动的基本单位、原核与真核、细胞的多样性与统一性。",
        "unit": "必修一",
        "order": 1,
        "difficulty": "easy",
        "coverIcon": "microscope",
        "levels": [
            {"id": "cell_basic_unit", "title": "细胞是生命活动的基本单位", "order": 1},
            {"id": "cell_diversity_unity", "title": "细胞的多样性和统一性", "order": 2},
        ],
    },
    {
        "id": "molecules_of_cell",
        "title": "组成细胞的分子",
        "description": "组成细胞的元素和化合物、水和无机盐、糖类与脂质、蛋白质、核酸。",
        "unit": "必修一",
        "order": 2,
        "difficulty": "medium",
        "coverIcon": "flask-conical",
        "levels": [
            {"id": "elements_compounds", "title": "细胞中的元素和化合物", "order": 1},
            {"id": "inorganic", "title": "细胞中的无机物", "order": 2},
            {"id": "carb_lipid", "title": "细胞中的糖类和脂质", "order": 3},
            {"id": "protein", "title": "蛋白质是生命活动的主要承担者", "order": 4},
            {"id": "nucleic_acid", "title": "核酸是遗传信息的携带者", "order": 5},
        ],
    },
    {
        "id": "basic_structure",
        "title": "细胞的基本结构",
        "description": "细胞膜、细胞器、生物膜系统和细胞核共同构成细胞结构与功能的基础。",
        "unit": "必修一",
        "order": 3,
        "difficulty": "medium",
        "coverIcon": "microscope",
        "levels": [
            {"id": "cell_membrane", "title": "细胞膜的结构和功能", "order": 1},
            {"id": "organelles_cooperation", "title": "细胞器之间的分工合作", "order": 2},
            {"id": "cell_nucleus", "title": "细胞核的结构和功能", "order": 3},
        ],
    },
    {
        "id": "substance_transport",
        "title": "细胞的物质输入和输出",
        "description": "从渗透作用到跨膜运输,理解细胞如何与环境进行物质交换。",
        "unit": "必修一",
        "order": 4,
        "difficulty": "medium",
        "coverIcon": "flask-conical",
        "levels": [
            {"id": "passive_transport", "title": "被动运输", "order": 1},
            {"id": "active_transport_endocytosis", "title": "主动运输与胞吞、胞吐", "order": 2},
        ],
    },
    {
        "id": "energy_supply",
        "title": "细胞的能量供应和利用",
        "description": "酶、ATP、细胞呼吸和光合作用串联起细胞能量转换。",
        "unit": "必修一",
        "order": 5,
        "difficulty": "hard",
        "coverIcon": "zap",
        "levels": [
            {"id": "enzymes", "title": "降低化学反应活化能的酶", "order": 1},
            {"id": "atp_energy", "title": "细胞的能量“货币”ATP", "order": 2},
            {"id": "cellular_respiration", "title": "细胞呼吸的原理和应用", "order": 3},
            {"id": "photosynthesis", "title": "光合作用与能量转化", "order": 4},
        ],
    },
    {
        "id": "cell_life_history",
        "title": "细胞的生命历程",
        "description": "细胞通过增殖、分化、衰老和死亡完成个体生命活动的基本过程。",
        "unit": "必修一",
        "order": 6,
        "difficulty": "medium",
        "coverIcon": "sprout",
        "levels": [
            {"id": "cell_proliferation", "title": "细胞的增殖", "order": 1},
            {"id": "cell_differentiation", "title": "细胞的分化", "order": 2},
            {"id": "cell_aging_death", "title": "细胞的衰老和死亡", "order": 3},
        ],
    },
]


ACHIEVEMENTS = [
    {
        "id": "first_challenge",
        "title": "初入生命之门",
        "description": "完成第一次闯关。",
        "condition": "complete_first_quiz",
        "icon": "sprout",
    },
    {
        "id": "streak_5",
        "title": "连击新手",
        "description": "在一关中连续答对 5 题。",
        "condition": "streak_5",
        "icon": "zap",
    },
    {
        "id": "perfect_approach_cell",
        "title": "细胞探索大师",
        "description": "在「走近细胞」地图中获得满分。",
        "condition": "perfect_chapter:approach_cell",
        "icon": "award",
    },
    {
        "id": "perfect_molecules_of_cell",
        "title": "分子解析大师",
        "description": "在「组成细胞的分子」地图中获得满分。",
        "condition": "perfect_chapter:molecules_of_cell",
        "icon": "award",
    },
    {
        "id": "perfect_basic_structure",
        "title": "细胞结构工程师",
        "description": "在「细胞的基本结构」地图中获得满分。",
        "condition": "perfect_chapter:basic_structure",
        "icon": "award",
    },
    {
        "id": "perfect_substance_transport",
        "title": "跨膜运输调度员",
        "description": "在「细胞的物质输入和输出」地图中获得满分。",
        "condition": "perfect_chapter:substance_transport",
        "icon": "award",
    },
    {
        "id": "perfect_energy_supply",
        "title": "能量转换大师",
        "description": "在「细胞的能量供应和利用」地图中获得满分。",
        "condition": "perfect_chapter:energy_supply",
        "icon": "zap",
    },
    {
        "id": "perfect_cell_life_history",
        "title": "生命历程观察者",
        "description": "在「细胞的生命历程」地图中获得满分。",
        "condition": "perfect_chapter:cell_life_history",
        "icon": "award",
    },
    {
        "id": "complete_all",
        "title": "通关生命之旅",
        "description": "完成必修一全部关卡。",
        "condition": "complete_all_chapters",
        "icon": "trophy",
    },
    {
        "id": "clear_wrongbook_once",
        "title": "知错能改",
        "description": "清空一次错题本。",
        "condition": "clear_wrongbook_once",
        "icon": "eraser",
    },
]


SECTION_TAGS = {
    "cell_membrane": ["细胞膜", "流动镶嵌模型", "信息交流"],
    "organelles_cooperation": ["细胞器", "分泌蛋白", "生物膜系统"],
    "cell_nucleus": ["细胞核", "核孔", "染色质"],
    "passive_transport": ["渗透作用", "被动运输", "质壁分离"],
    "active_transport_endocytosis": ["主动运输", "胞吞", "胞吐"],
    "enzymes": ["酶", "活化能", "酶活性"],
    "atp_energy": ["ATP", "ADP", "直接能源物质"],
    "cellular_respiration": ["细胞呼吸", "有氧呼吸", "无氧呼吸"],
    "photosynthesis": ["光合作用", "光反应", "暗反应"],
    "cell_proliferation": ["细胞周期", "有丝分裂", "观察实验"],
    "cell_differentiation": ["细胞分化", "全能性", "基因选择性表达"],
    "cell_aging_death": ["细胞衰老", "细胞凋亡", "细胞自噬"],
}


CHAPTER_BY_LEVEL = {
    level["id"]: chapter["id"]
    for chapter in CHAPTERS
    for level in chapter["levels"]
}


DIFFICULTY_MAP = {"基础": "easy", "进阶": "medium", "挑战": "hard"}


def load_review_questions():
    tree = ast.parse(REVIEW_SCRIPT.read_text(encoding="utf-8"))
    for node in tree.body:
        if isinstance(node, ast.Assign):
            for target in node.targets:
                if isinstance(target, ast.Name) and target.id == "NEW_QUESTIONS":
                    return ast.literal_eval(node.value)
    raise RuntimeError("未找到 NEW_QUESTIONS")


def map_review_level(question):
    source = question["source"]
    stem = question["stem"]

    if "第3章第1节" in source or "细胞膜" in stem or "流动镶嵌" in stem:
        return "cell_membrane"
    if "第3章第3节" in source or "细胞核" in stem or "核孔" in stem:
        return "cell_nucleus"
    if "第3章第2节" in source or "分泌蛋白" in stem or "生物膜系统" in stem:
        return "organelles_cooperation"
    if "主动运输" in stem or "胞吞" in stem or "胞吐" in stem:
        return "active_transport_endocytosis"
    if "第4章" in source or "自由扩散" in stem or "协助扩散" in stem or "质壁分离" in stem or "红细胞" in stem:
        return "passive_transport"
    if "第5章第1节" in source or "酶" in stem:
        return "enzymes"
    if "第5章第2节" in source or "ATP" in stem or "ADP" in stem:
        return "atp_energy"
    if "第5章第3节" in source or "呼吸" in stem or "酵母菌" in stem or "破伤风" in stem:
        return "cellular_respiration"
    if "第5章第4节" in source or "光合作用" in stem or "叶绿体" in stem or "C3" in stem or "C5" in stem:
        return "photosynthesis"
    if "细胞周期" in stem or "有丝分裂" in stem or "根尖分生组织" in stem or "赤道板" in stem:
        return "cell_proliferation"
    if "分化" in stem or "全能性" in stem:
        return "cell_differentiation"
    if "衰老" in stem or "凋亡" in stem or "坏死" in stem or "自噬" in stem:
        return "cell_aging_death"
    raise RuntimeError(f"无法确认题目归属: {stem}")


def explain(question, answer_text):
    return f"✅ 正确：{answer_text}\n{question['analysis']}"


def convert_review_question(index, question):
    level_id = map_review_level(question)
    options = question["options"]
    answer_idx = ord(question["answer"]) - ord("A")
    answer_text = options[answer_idx]
    q_type = "true_false" if question["type"] == "判断" else "single_choice"
    if q_type == "true_false":
        options = ["正确", "错误"]
        answer_text = options[answer_idx]

    return {
        "id": f"b1_review_{index:03d}",
        "chapterId": CHAPTER_BY_LEVEL[level_id],
        "levelId": level_id,
        "unit": "必修一",
        "type": q_type,
        "difficulty": DIFFICULTY_MAP.get(question["difficulty"], "medium"),
        "question": question["stem"],
        "options": options,
        "answer": answer_text,
        "explanation": explain(question, answer_text),
        "tags": SECTION_TAGS[level_id],
        "source": question["source"],
        "image": None,
    }


def q(item_id, level_id, difficulty, stem, options, answer, explanation, tags, source):
    return {
        "id": item_id,
        "chapterId": CHAPTER_BY_LEVEL[level_id],
        "levelId": level_id,
        "unit": "必修一",
        "type": "single_choice",
        "difficulty": difficulty,
        "question": stem,
        "options": options,
        "answer": answer,
        "explanation": explanation,
        "tags": tags,
        "source": source,
        "image": None,
    }


EXTRA_QUESTIONS = [
    q(
        "b1_extra_001",
        "cell_membrane",
        "medium",
        "判断细胞膜内外侧时，下列依据最可靠的是",
        ["糖蛋白或糖被所在的一侧通常为细胞膜外侧", "磷脂分子尾部朝向的一侧一定是细胞膜外侧", "蛋白质数量较多的一侧一定是细胞膜外侧", "颜色较深的一侧一定是细胞膜外侧"],
        "糖蛋白或糖被所在的一侧通常为细胞膜外侧",
        "✅ 正确：糖蛋白或糖被所在的一侧通常为细胞膜外侧。\n❌ B：磷脂尾部疏水，朝向磷脂双分子层内部，不能区分膜内外侧。\n❌ C：膜蛋白分布具有不对称性，但不能简单用数量多少判断内外侧。\n❌ D：模式图颜色是人为标注，不是判断细胞膜内外侧的生物学依据。",
        ["细胞膜", "糖被", "流动镶嵌模型"],
        "基础知识填空《分子与细胞》P8；人教版必修1 第3章第1节",
    ),
    q(
        "b1_extra_002",
        "organelles_cooperation",
        "medium",
        "下列关于线粒体和叶绿体的比较，正确的是",
        ["二者都具有双层膜，并且都含有少量 DNA", "二者都存在于所有真核细胞中", "线粒体能进行光合作用，叶绿体能进行有氧呼吸", "二者都不含核糖体，蛋白质完全由细胞质基质合成"],
        "二者都具有双层膜，并且都含有少量 DNA",
        "✅ 正确：线粒体和叶绿体都具有双层膜，且都含有少量 DNA 和核糖体，体现其半自主性。\n❌ B：叶绿体主要存在于绿色植物能进行光合作用的细胞中，动物细胞没有叶绿体。\n❌ C：线粒体是有氧呼吸的主要场所，叶绿体是光合作用的场所，功能不能颠倒。\n❌ D：二者都含有少量核糖体，并能合成部分自身需要的蛋白质。",
        ["线粒体", "叶绿体", "细胞器"],
        "基础知识填空《分子与细胞》P9-P10；人教版必修1 第3章第2节",
    ),
    q(
        "b1_extra_003",
        "organelles_cooperation",
        "hard",
        "用同位素标记氨基酸追踪分泌蛋白合成和运输，放射性最可能依次出现在",
        ["核糖体、内质网、高尔基体、分泌小泡", "高尔基体、核糖体、内质网、分泌小泡", "内质网、高尔基体、细胞核、分泌小泡", "核糖体、中心体、溶酶体、细胞膜"],
        "核糖体、内质网、高尔基体、分泌小泡",
        "✅ 正确：分泌蛋白先在核糖体合成，经内质网初步加工和运输，再经高尔基体加工、分类和包装，最后通过分泌小泡运至细胞膜。\n❌ B：高尔基体不可能早于核糖体出现放射性。\n❌ C：细胞核不是分泌蛋白运输路径中的加工站。\n❌ D：中心体和溶酶体不是典型分泌蛋白运输路线。",
        ["分泌蛋白", "内质网", "高尔基体", "核糖体"],
        "基础知识填空《分子与细胞》P10；人教版必修1 第3章第2节",
    ),
    q(
        "b1_extra_004",
        "cell_nucleus",
        "easy",
        "关于染色质和染色体的关系，下列叙述正确的是",
        ["二者是同一种物质在细胞不同时期的不同存在状态", "染色质主要由 RNA 和脂质组成", "染色体只存在于原核细胞中", "染色质和染色体所含遗传信息完全不同"],
        "二者是同一种物质在细胞不同时期的不同存在状态",
        "✅ 正确：染色质和染色体主要由 DNA 和蛋白质组成，是同一种物质在细胞不同时期的两种存在状态。\n❌ B：染色质的主要成分是 DNA 和蛋白质，不是 RNA 和脂质。\n❌ C：原核细胞没有以核膜为界限的细胞核，也没有典型染色体结构。\n❌ D：二者物质基础相同，遗传信息并非完全不同。",
        ["染色质", "染色体", "DNA", "细胞核"],
        "基础知识填空《分子与细胞》P12；人教版必修1 第3章第3节",
    ),
    q(
        "b1_extra_005",
        "cell_nucleus",
        "medium",
        "关于核孔的功能，下列理解正确的是",
        ["核孔实现核质之间频繁的物质交换和信息交流，并具有选择性", "核孔越多，任何大分子都能自由出入细胞核", "核孔只允许 DNA 分子进出细胞核", "核孔是原核细胞拟核与细胞质之间的通道"],
        "核孔实现核质之间频繁的物质交换和信息交流，并具有选择性",
        "✅ 正确：核孔是核质之间物质交换和信息交流的通道，但并不意味着所有物质都能自由通过。\n❌ B：核孔具有选择性，“自由出入”过度绝对。\n❌ C：DNA 通常不通过核孔进出细胞核，mRNA、蛋白质等才常通过核孔参与核质交流。\n❌ D：原核细胞没有核膜包被的细胞核，也没有核孔结构。",
        ["核孔", "细胞核", "物质交换"],
        "基础知识填空《分子与细胞》P12；人教版必修1 第3章第3节",
    ),
    q(
        "b1_extra_006",
        "cell_nucleus",
        "hard",
        "伞藻嫁接实验和核移植实验共同支持的结论最接近于",
        ["细胞核控制细胞的遗传和代谢活动", "细胞质中没有任何遗传信息", "细胞膜是遗传信息的主要储存场所", "细胞核是细胞内所有化学反应发生的唯一场所"],
        "细胞核控制细胞的遗传和代谢活动",
        "✅ 正确：相关实验说明细胞核中含有遗传信息，是细胞代谢和遗传的控制中心。\n❌ B：线粒体、叶绿体中也含少量 DNA，不能说细胞质中没有任何遗传信息。\n❌ C：遗传信息主要储存在 DNA 中，真核细胞的 DNA 主要在细胞核内，而非细胞膜。\n❌ D：细胞质基质和细胞器中也发生大量化学反应，细胞核不是唯一场所。",
        ["细胞核", "遗传信息", "控制中心"],
        "基础知识填空《分子与细胞》P12-P13；人教版必修1 第3章第3节",
    ),
    q(
        "b1_extra_007",
        "passive_transport",
        "hard",
        "将已发生质壁分离的成熟植物细胞放入清水中，若细胞仍保持活性，通常会出现",
        ["质壁分离复原", "细胞壁立即溶解", "原生质层继续与细胞壁分离", "细胞核消失，细胞死亡"],
        "质壁分离复原",
        "✅ 正确：外界溶液浓度降低后，水分进入细胞，原生质层逐渐贴近细胞壁，出现质壁分离复原。\n❌ B：清水不会导致细胞壁立即溶解。\n❌ C：继续分离通常发生在外界溶液浓度仍高于细胞液浓度时。\n❌ D：只要细胞保持活性，质壁分离复原是可发生的，不会因放入清水而必然死亡。",
        ["质壁分离", "渗透作用", "植物细胞"],
        "基础知识填空《分子与细胞》P14-P15；人教版必修1 第4章第1节",
    ),
    q(
        "b1_extra_008",
        "active_transport_endocytosis",
        "medium",
        "主动运输对细胞生命活动的重要意义主要在于",
        ["能按照细胞需要选择吸收或排出物质，维持细胞内外浓度差", "能让所有物质都不消耗能量地进入细胞", "只运输水分子，维持细胞形态", "使细胞膜失去选择透过性，方便物质交换"],
        "能按照细胞需要选择吸收或排出物质，维持细胞内外浓度差",
        "✅ 正确：主动运输可逆浓度梯度运输，使细胞主动选择吸收所需物质、排出代谢废物和有害物质，维持细胞内环境。\n❌ B：主动运输通常需要能量，不是“不消耗能量”。\n❌ C：水分子进出主要与渗透作用和水通道有关，不是主动运输的唯一对象。\n❌ D：主动运输体现选择性，而不是使细胞膜失去选择透过性。",
        ["主动运输", "选择透过性", "浓度差"],
        "基础知识填空《分子与细胞》P17；人教版必修1 第4章第2节",
    ),
    q(
        "b1_extra_009",
        "active_transport_endocytosis",
        "hard",
        "下列关于载体蛋白介导的主动运输的叙述，正确的是",
        ["载体蛋白通常具有特异性，且运输过程可消耗能量", "载体蛋白只参与自由扩散", "主动运输一定不需要膜蛋白参与", "只要物质顺浓度梯度运输，就一定是主动运输"],
        "载体蛋白通常具有特异性，且运输过程可消耗能量",
        "✅ 正确：主动运输常需要载体蛋白协助，载体蛋白具有特异性，且逆浓度梯度运输需要能量。\n❌ B：自由扩散不需要载体蛋白。\n❌ C：主动运输通常需要载体蛋白参与。\n❌ D：顺浓度梯度运输通常属于被动运输，不能判为主动运输。",
        ["主动运输", "载体蛋白", "能量"],
        "基础知识填空《分子与细胞》P17；人教版必修1 第4章第2节",
    ),
    q(
        "b1_extra_010",
        "enzymes",
        "medium",
        "关于酶活性与温度、pH 的关系，下列说法正确的是",
        ["每种酶通常都有适宜的温度和 pH 条件", "低温和高温都会永久破坏所有酶的空间结构", "只要温度适宜，pH 对酶活性没有影响", "酶活性越高，酶的专一性越弱"],
        "每种酶通常都有适宜的温度和 pH 条件",
        "✅ 正确：酶活性受温度和 pH 影响，不同酶通常有各自适宜的条件。\n❌ B：高温、过酸、过碱常使酶空间结构遭到破坏；低温一般降低酶活性，但不一定永久破坏结构。\n❌ C：pH 也是影响酶活性的重要因素。\n❌ D：高效性和专一性是酶的不同特性，不存在活性越高专一性越弱的必然关系。",
        ["酶活性", "温度", "pH", "专一性"],
        "基础知识填空《分子与细胞》P18-P19；人教版必修1 第5章第1节",
    ),
    q(
        "b1_extra_011",
        "atp_energy",
        "medium",
        "关于 ATP 分子结构的叙述，正确的是",
        ["ATP 中的 A 表示腺苷，含有一个腺嘌呤和一个核糖", "ATP 中含有三个特殊化学键，全部断裂后释放大量能量", "ATP 的中文名称是腺嘌呤二核苷酸", "ATP 中的 T 表示胸腺嘧啶"],
        "ATP 中的 A 表示腺苷，含有一个腺嘌呤和一个核糖",
        "✅ 正确：ATP 中的 A 表示腺苷，由腺嘌呤和核糖组成。\n❌ B：ATP 含有两个特殊的化学键，不是三个。\n❌ C：ATP 是腺苷三磷酸，不是腺嘌呤二核苷酸。\n❌ D：T 表示三磷酸中的“三”，不是胸腺嘧啶。",
        ["ATP", "腺苷", "特殊化学键"],
        "基础知识填空《分子与细胞》P20；人教版必修1 第5章第2节",
    ),
    q(
        "b1_extra_012",
        "atp_energy",
        "hard",
        "不同细胞中 ATP 合成所需能量来源可能不同。下列说法正确的是",
        ["动物细胞可通过细胞呼吸为 ATP 合成提供能量", "植物细胞只能通过光合作用合成 ATP，不能通过细胞呼吸合成 ATP", "细菌没有线粒体，因此一定不能合成 ATP", "ATP 合成不需要能量输入"],
        "动物细胞可通过细胞呼吸为 ATP 合成提供能量",
        "✅ 正确：动物细胞主要通过细胞呼吸释放能量，用于 ATP 合成。\n❌ B：植物细胞既能通过光合作用相关过程合成 ATP，也能通过细胞呼吸合成 ATP。\n❌ C：许多细菌虽无线粒体，但仍可在细胞质和细胞膜等结构上进行能量转换并合成 ATP。\n❌ D：ATP 合成是吸能过程，需要能量输入。",
        ["ATP", "细胞呼吸", "光合作用", "能量转换"],
        "基础知识填空《分子与细胞》P20；人教版必修1 第5章第2节",
    ),
    q(
        "b1_extra_013",
        "cell_differentiation",
        "medium",
        "同一个体中神经细胞和肌肉细胞形态、功能不同，根本原因通常是",
        ["基因的选择性表达不同", "两类细胞含有的遗传物质完全不同", "神经细胞没有细胞核，肌肉细胞有细胞核", "肌肉细胞由无机物直接转化而来"],
        "基因的选择性表达不同",
        "✅ 正确：细胞分化的实质是基因的选择性表达，导致细胞形态、结构和功能发生稳定性差异。\n❌ B：同一个体不同体细胞通常含有相同的遗传物质。\n❌ C：神经细胞和肌肉细胞一般都有细胞核。\n❌ D：肌肉细胞来源于细胞分裂和分化，不是无机物直接转化。",
        ["细胞分化", "基因选择性表达", "遗传物质"],
        "基础知识填空《分子与细胞》P31；人教版必修1 第6章第2节",
    ),
    q(
        "b1_extra_014",
        "cell_differentiation",
        "hard",
        "关于干细胞和细胞分化的叙述，正确的是",
        ["干细胞具有分裂和分化成多种细胞的潜能", "所有干细胞都能直接发育成完整个体", "细胞分化过程中 DNA 序列必然大量改变", "高度分化的细胞一定不能表达任何基因"],
        "干细胞具有分裂和分化成多种细胞的潜能",
        "✅ 正确：干细胞保留一定的分裂和分化能力，可在适宜条件下分化成多种细胞。\n❌ B：不同干细胞潜能不同，并非所有干细胞都能发育成完整个体。\n❌ C：细胞分化主要是基因选择性表达的结果，DNA 序列通常不变。\n❌ D：高度分化的细胞仍会表达维持自身结构和功能所需的基因。",
        ["干细胞", "细胞分化", "全能性"],
        "基础知识填空《分子与细胞》P31-P32；人教版必修1 第6章第2节",
    ),
    q(
        "b1_extra_015",
        "cell_aging_death",
        "medium",
        "蝌蚪尾的消失、人体胚胎发育中指间细胞的消失，主要属于",
        ["细胞凋亡", "细胞坏死", "细胞癌变", "细胞无丝分裂"],
        "细胞凋亡",
        "✅ 正确：这些过程是由基因决定的程序性细胞死亡，对个体正常发育有积极意义，属于细胞凋亡。\n❌ B：细胞坏死多由不利因素造成，是被动的病理性损伤。\n❌ C：细胞癌变是细胞异常增殖，不是这些结构消失的原因。\n❌ D：无丝分裂是细胞增殖方式，与题干现象不符。",
        ["细胞凋亡", "个体发育", "程序性死亡"],
        "基础知识填空《分子与细胞》P33；人教版必修1 第6章第3节",
    ),
    q(
        "b1_extra_016",
        "cell_aging_death",
        "hard",
        "关于个体衰老与细胞衰老的关系，下列叙述最合理的是",
        ["多细胞生物个体衰老与体内细胞普遍衰老有关", "年轻个体体内不存在衰老细胞", "单细胞生物的细胞衰老与个体衰老完全无关", "细胞衰老一定导致细胞立即坏死"],
        "多细胞生物个体衰老与体内细胞普遍衰老有关",
        "✅ 正确：多细胞生物个体衰老通常与体内细胞普遍衰老有关，但二者不能简单等同。\n❌ B：年轻个体体内也会有细胞衰老和更新。\n❌ C：单细胞生物的细胞衰老往往就是个体衰老。\n❌ D：细胞衰老不等于立即坏死，衰老细胞仍可能存活一段时间。",
        ["细胞衰老", "个体衰老", "细胞死亡"],
        "基础知识填空《分子与细胞》P32；人教版必修1 第6章第3节",
    ),
    q(
        "b1_extra_017",
        "photosynthesis",
        "hard",
        "在其他条件适宜时，突然增强光照，短时间内叶绿体中 C3 和 C5 的变化最可能是",
        ["C3 减少，C5 增加", "C3 增加，C5 减少", "C3 和 C5 都减少", "C3 和 C5 都不变"],
        "C3 减少，C5 增加",
        "✅ 正确：光照增强使光反应提供更多 ATP 和 NADPH，C3 还原加快，短时间内 C3 减少；C5 再生加快并积累，C5 增加。\n❌ B：这是 CO2 增加或 C3 还原受阻时更可能出现的方向，不能套用。\n❌ C：C5 通常不会与 C3 同时减少。\n❌ D：暗反应中间产物会随光反应供能变化而短时改变。",
        ["光合作用", "C3", "C5", "光反应"],
        "基础知识填空《分子与细胞》P27；人教版必修1 第5章第4节",
    ),
]


def main():
    existing = json.loads((DATA_DIR / "questions.json").read_text(encoding="utf-8"))
    base_questions = [item for item in existing if not item["id"].startswith("b1_")]

    review_questions = [
        convert_review_question(i + 1, item)
        for i, item in enumerate(load_review_questions())
    ]

    all_questions = base_questions + review_questions + EXTRA_QUESTIONS

    (DATA_DIR / "chapters.json").write_text(
        json.dumps(CHAPTERS, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    (DATA_DIR / "achievements.json").write_text(
        json.dumps(ACHIEVEMENTS, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    (DATA_DIR / "questions.json").write_text(
        json.dumps(all_questions, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    counts = {}
    for item in all_questions:
        counts[item["levelId"]] = counts.get(item["levelId"], 0) + 1

    print(f"chapters={len(CHAPTERS)} levels={len(CHAPTER_BY_LEVEL)} questions={len(all_questions)}")
    for chapter in CHAPTERS:
        for level in chapter["levels"]:
            print(f"{level['id']}: {counts.get(level['id'], 0)}")


if __name__ == "__main__":
    main()
