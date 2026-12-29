import { AcademicApiService } from './academic-api'

const INVALID_GRADES = new Set(['', '-', '**', 'null', 'undefined'])

export function isValidGrade(grade?: string | null): boolean {
  if (!grade) return false
  return !INVALID_GRADES.has(grade.trim().toLowerCase())
}

function registerCourseGrade(gradeMap: Map<string, string>, rawCode: string | undefined, grade: string) {
  if (!rawCode) return
  const upper = rawCode.trim().toUpperCase()
  if (!upper) return
  gradeMap.set(upper, grade)

  const beforeParen = upper.split('(')[0].trim()
  if (beforeParen) gradeMap.set(beforeParen, grade)

  const parenMatch = upper.match(/\(([^)]+)\)/)
  if (parenMatch?.[1]) {
    const inside = parenMatch[1].trim()
    if (inside) gradeMap.set(inside, grade)
  }
}

export async function buildStudentGradeMap(params: {
  nim: string
  prodiCode?: string | null
  kurikulum?: string | null
}): Promise<Map<string, string>> {
  const gradeMap = new Map<string, string>()
  try {
    const curr = await AcademicApiService.getStudentCourses({
      nim: params.nim,
      prodiCode: params.prodiCode || 'FSIH',
      kurikulum: params.kurikulum || '2024',
    })
    for (const c of curr.data || []) {
      if (isValidGrade(c.grade)) {
        const cleanGrade = c.grade!.trim()
        registerCourseGrade(gradeMap, c.kode_mk, cleanGrade)
        registerCourseGrade(gradeMap, c.primary_kode, cleanGrade)
      }
    }
  } catch {
    // ignore fallback failure
  }
  return gradeMap
}

export function resolveItemGrade(
  item: { kodeMatkul: string; grade?: string | null },
  gradeMap: Map<string, string>
): string | null {
  if (isValidGrade(item.grade)) return item.grade!.trim()
  const upper = item.kodeMatkul.trim().toUpperCase()
  const beforeParen = upper.split('(')[0].trim()
  const parenMatch = upper.match(/\(([^)]+)\)/)
  const insideParen = parenMatch?.[1]?.trim()

  return (
    gradeMap.get(upper) ||
    gradeMap.get(beforeParen) ||
    (insideParen ? gradeMap.get(insideParen) : undefined) ||
    null
  )
}

export async function enrichPengajuanItemsWithGrades<
  T extends { kodeMatkul: string; grade?: string | null }
>(
  items: T[],
  params: { nim: string; prodiCode?: string | null; kurikulum?: string | null }
): Promise<T[]> {
  if (!items.some((it) => !isValidGrade(it.grade))) {
    return items
  }
  const gradeMap = await buildStudentGradeMap(params)
  if (gradeMap.size === 0) return items

  return items.map((it) => ({
    ...it,
    grade: resolveItemGrade(it, gradeMap),
  }))
}

