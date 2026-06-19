import { useEffect } from 'react'
import { HashRouter, Routes, Route, useLocation } from 'react-router-dom'
import Layout from '../components/Layout.jsx'
import HomePage from '../pages/HomePage.jsx'
import ChapterSelectPage from '../pages/ChapterSelectPage.jsx'
import QuizPage from '../pages/QuizPage.jsx'
import ResultPage from '../pages/ResultPage.jsx'
import WrongBookPage from '../pages/WrongBookPage.jsx'
import ReviewPage from '../pages/ReviewPage.jsx'
import AchievementPage from '../pages/AchievementPage.jsx'
import TeacherGuidePage from '../pages/TeacherGuidePage.jsx'
import AuthCallbackPage from '../pages/AuthCallbackPage.jsx'

function ScrollToTop() {
  const { pathname } = useLocation()

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0 })
  }, [pathname])

  return null
}

// 使用 HashRouter：GitHub Pages 上刷新子路由不会 404。
export default function AppRouter() {
  return (
    <HashRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <ScrollToTop />
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/chapters" element={<ChapterSelectPage />} />
          <Route path="/quiz/:chapterId/:levelId" element={<QuizPage />} />
          <Route path="/result/:chapterId/:levelId" element={<ResultPage />} />
          <Route path="/wrong-book" element={<WrongBookPage />} />
          <Route path="/review" element={<ReviewPage />} />
          <Route path="/achievements" element={<AchievementPage />} />
          <Route path="/teacher-guide" element={<TeacherGuidePage />} />
          <Route path="/auth/callback" element={<AuthCallbackPage />} />
          <Route path="*" element={<HomePage />} />
        </Route>
      </Routes>
    </HashRouter>
  )
}
