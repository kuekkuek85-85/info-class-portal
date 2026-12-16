import { fail, guard, ok } from "@/lib/api";
import { listRoster } from "@/lib/db";
import { isExtraSeat, isGroupKey } from "@/lib/group-roster";
import { isTeacher, requireTeacher } from "@/lib/teacher-guard";
import type { ClassNo } from "@/lib/types";

/**
 * 분반 명렬표 (교사 전용): GET ?groupKey=mt-tue-1
 * 수강 명단(enrollments)의 학번에 명렬표 이름을 붙여 돌려준다. 읽기만 한다.
 * 30번·90번대는 화면에서 거를 수 있게 extra 표시만 붙인다.
 */
export async function GET(request: Request) {
  return guard(async () => {
    const me = await requireTeacher();
    if (!isTeacher(me)) return me;

    const groupKey = new URL(request.url).searchParams.get("groupKey") ?? "";
    if (!isGroupKey(groupKey)) return fail("invalid_input", "분반 열쇠 형식이 올바르지 않습니다.");

    // groupKey 경로는 classNo 를 쓰지 않는다 (수강 명단으로 찾음)
    const students = await listRoster({ classNo: 1 as ClassNo, groupKey });
    return ok({
      groupKey,
      students: students.map((s) => ({
        studentId: s.studentId,
        name: s.name,
        classNo: s.classNo,
        number: s.number,
        extra: isExtraSeat(s.studentId),
      })),
    });
  });
}
