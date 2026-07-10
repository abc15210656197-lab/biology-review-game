import { BookOpen, FileJson, ShieldCheck, UploadCloud, WifiOff } from 'lucide-react'
import SaveResetPanel from '../components/SaveResetPanel.jsx'
import { chapters, questions, achievements } from '../data/index.js'

export default function TeacherGuidePage() {
  return (
    <div className="page teacher-page">
      <div className="page-head">
        <span className="stage-pill">教师维护</span>
        <h1 className="page-title">维护与交付说明</h1>
        <p className="muted">这里给不写代码的老师看:题目在哪里、怎么验收、怎么清空本机存档。</p>
      </div>

      <section className="teacher-hero card">
        <div>
          <span className="quest-zone">当前题库</span>
          <h2>必修一前两章 · {chapters.length} 张地图 · {questions.length} 道题</h2>
          <p>题目仍是草稿,需要老师终审。新增或修改题目时,优先改 `src/data/questions.json`。</p>
        </div>
        <div className="teacher-stats" aria-label="项目统计">
          <span><strong>{chapters.reduce((sum, chapter) => sum + chapter.levels.length, 0)}</strong> 关</span>
          <span><strong>{achievements.length}</strong> 枚成就</span>
        </div>
      </section>

      <section className="teacher-grid">
        <article className="teacher-card card">
          <FileJson size={24} />
          <h2>改题位置</h2>
          <p>`src/data/questions.json` 改题目;`chapters.json` 改地图和关卡;`achievements.json` 改成就。</p>
        </article>
        <article className="teacher-card card">
          <BookOpen size={24} />
          <h2>审核重点</h2>
          <p>答案唯一、解析逐项拆干扰项、不超纲、教材出处写到具体章节。</p>
        </article>
        <article className="teacher-card card">
          <UploadCloud size={24} />
          <h2>发布方式</h2>
          <p>运行 `npm run build` 生成 `dist/`,可部署到 GitHub Pages,也可打包离线分发。</p>
        </article>
        <article className="teacher-card card">
          <ShieldCheck size={24} />
          <h2>隐私边界</h2>
          <p>无登录、无后端、无成绩上传。学习记录只保存在学生自己的浏览器。</p>
        </article>
        <article className="teacher-card card">
          <WifiOff size={24} />
          <h2>离线使用</h2>
          <p>构建后打开 `dist/index.html` 即可离线试玩;图片资源都随包放在本地。</p>
        </article>
      </section>

      <section className="progress-summary card teacher-reset">
        <h2>本机调试存档</h2>
        <p className="muted">老师或维护者演示前,可以清掉本机浏览器里的试玩记录。</p>
        <SaveResetPanel />
      </section>
    </div>
  )
}
