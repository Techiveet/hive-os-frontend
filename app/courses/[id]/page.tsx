"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  BarChart3,
  BookOpenCheck,
  CheckCircle2,
  Clock3,
  FileText,
  Layers,
  Lock,
  PlayCircle,
  Radio,
  ShieldCheck,
  Users,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { getAccessToken } from "@/lib/runtime-context";
import {
  learningApi,
  publicLearningApi,
  type LmsLessonType,
  type LmsPublicLesson,
} from "@/modules/Lms/api";
import { CourseCard } from "../course-card";
import { CourseReviews } from "@/modules/Lms/components/course-reviews";
import {
  LMS_FONT_HREF,
  LMS_FONT_STACK,
  LMS_TOKENS,
  LmsSiteFooter,
  LmsSiteHeader,
  LOGIN_HREF,
  REGISTER_HREF,
  Stars,
  TemplateImage,
  useLmsPublicBrand,
} from "@/modules/Lms/components/lms-site";

const LEVEL_LABELS: Record<string, string> = {
  beginner: "Beginner",
  intermediate: "Intermediate",
  advanced: "Advanced",
  expert: "Expert",
};

const LESSON_ICONS: Record<LmsLessonType, typeof PlayCircle> = {
  video: PlayCircle,
  article: FileText,
  live: Radio,
  assessment: CheckCircle2,
  file: FileText,
  link: FileText,
};

function formatDuration(minutes: number) {
  if (!Number.isFinite(minutes) || minutes <= 0) return "Self-paced";
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
}

function LessonRow({ lesson, index }: { lesson: LmsPublicLesson; index: number }) {
  const Icon = LESSON_ICONS[lesson.content_type] ?? FileText;

  return (
    <div
      className="flex items-center gap-4 rounded-2xl border px-4 py-4"
      style={{
        borderColor: LMS_TOKENS.border,
        backgroundColor: LMS_TOKENS.surface,
      }}
    >
      <span
        className="grid size-10 shrink-0 place-items-center rounded-full text-sm font-bold"
        style={{ backgroundColor: LMS_TOKENS.lavender, color: LMS_TOKENS.purple }}
      >
        {String(index + 1).padStart(2, "0")}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-bold" style={{ color: LMS_TOKENS.navy }}>
          {lesson.title}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]" style={{ color: LMS_TOKENS.muted }}>
          <span className="inline-flex items-center gap-1.5 capitalize">
            <Icon className="size-3.5" aria-hidden="true" />
            {lesson.content_type}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Clock3 className="size-3.5" aria-hidden="true" />
            {formatDuration(lesson.duration_minutes)}
          </span>
        </div>
      </div>
      <span
        className="inline-flex shrink-0 items-center gap-1.5 text-xs font-medium"
        style={{ color: LMS_TOKENS.muted }}
      >
        <Lock className="size-3.5" aria-hidden="true" />
        Locked
      </span>
    </div>
  );
}

function enrollErrorMessage(error: unknown) {
  const response = (error as { response?: { data?: { message?: string } } })?.response?.data?.message;
  if (response) return response;
  if (error instanceof Error && error.message) return error.message;
  return "Could not enroll in this course.";
}

export default function CourseDetailPage() {
  const params = useParams<{ id: string }>();
  const courseId = Array.isArray(params?.id) ? params.id[0] : params?.id;
  const router = useRouter();
  const queryClient = useQueryClient();
  const { brandSettings, brandName } = useLmsPublicBrand();

  const { data: course, isLoading, isError } = useQuery({
    queryKey: ["publicLmsCourse", courseId],
    queryFn: () => publicLearningApi.getCourse(courseId as string),
    enabled: Boolean(courseId),
    retry: 1,
  });

  /*
   * This is a public page, but a signed-in learner reaches it too — from search,
   * a shared link, or the catalogue. It used to offer "Enroll now" and "I
   * already have an account" unconditionally, so someone already enrolled was
   * invited to sign up again, and the second button sent them to /lms-login,
   * which clears the session: clicking it logged them out.
   */
  const [signedIn, setSignedIn] = React.useState(false);
  React.useEffect(() => setSignedIn(Boolean(getAccessToken())), []);

  const { data: myLearning } = useQuery({
    queryKey: ["lms", "my-learning"],
    queryFn: learningApi.getMyLearning,
    enabled: signedIn,
    retry: false,
  });

  const isEnrolled = React.useMemo(
    () => (myLearning ?? []).some((enrolment) => enrolment.course_id === courseId && enrolment.status !== "cancelled"),
    [myLearning, courseId],
  );

  const enroll = useMutation({
    mutationFn: () => learningApi.enrollInCourse(courseId as string),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["lms", "my-learning"] });
      await queryClient.invalidateQueries({ queryKey: ["lms", "course", courseId] });
      router.push(`/learn/courses/${courseId}`);
    },
    onError: (error: unknown) => toast.error(enrollErrorMessage(error)),
  });

  const styleVars = { fontFamily: LMS_FONT_STACK } as React.CSSProperties;

  const shell = (children: React.ReactNode) => (
    <main
      className="min-h-screen antialiased"
      style={{ ...styleVars, backgroundColor: LMS_TOKENS.surface, color: LMS_TOKENS.navy }}
    >
      { }
      <link rel="stylesheet" href={LMS_FONT_HREF} precedence="default" />
      <LmsSiteHeader brandSettings={brandSettings} brandName={brandName} />
      {children}
      <LmsSiteFooter brandSettings={brandSettings} brandName={brandName} />
    </main>
  );

  if (isLoading) {
    return shell(
      <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="h-8 w-40 animate-pulse rounded-full" style={{ backgroundColor: LMS_TOKENS.lightBg }} />
        <div className="mt-6 h-14 w-3/4 animate-pulse rounded-2xl" style={{ backgroundColor: LMS_TOKENS.lightBg }} />
        <div className="mt-10 aspect-video w-full animate-pulse rounded-3xl" style={{ backgroundColor: LMS_TOKENS.lightBg }} />
      </div>
    );
  }

  if (isError || !course) {
    return shell(
      <div className="mx-auto max-w-3xl px-4 py-24 text-center sm:px-6 lg:px-8">
        <h1 className="text-3xl font-bold" style={{ color: LMS_TOKENS.navy }}>
          Course not found
        </h1>
        <p className="mt-4 text-base" style={{ color: LMS_TOKENS.muted }}>
          This course may be unpublished or no longer available.
        </p>
        <Button
          asChild
          className="mt-8 h-12 rounded-lg px-7 font-medium text-white"
          style={{ backgroundColor: LMS_TOKENS.purple }}
        >
          <Link href="/courses">
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to courses
          </Link>
        </Button>
      </div>
    );
  }

  const included = [
    { icon: BookOpenCheck, label: `${course.lessons_count} ${course.lessons_count === 1 ? "lesson" : "lessons"}` },
    { icon: Clock3, label: formatDuration(course.duration_minutes) },
    { icon: BarChart3, label: LEVEL_LABELS[course.level] ?? course.level },
    { icon: Users, label: `${course.enrollments_count} enrolled` },
    { icon: ShieldCheck, label: "Progress tracking" },
    { icon: BadgeCheck, label: "Completion record" },
  ];

  return shell(
    <>
      {/* ===== Page header (dark) ===== */}
      <section className="relative overflow-hidden" style={{ backgroundColor: LMS_TOKENS.navySolid }}>
        <div
          className="pointer-events-none absolute inset-0"
          aria-hidden="true"
          style={{
            background:
              "radial-gradient(40rem 40rem at 90% -10%, rgba(100,64,251,0.34), transparent 60%)",
          }}
        />
        <div className="relative mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
          <nav className="flex items-center gap-2 text-sm text-white/55" aria-label="Breadcrumb">
            <Link href="/" className="transition hover:text-white">Home</Link>
            <span aria-hidden="true">/</span>
            <Link href="/courses" className="transition hover:text-white">Courses</Link>
            <span aria-hidden="true">/</span>
            <span className="truncate text-white/85">{course.title}</span>
          </nav>

          <div className="mt-6 max-w-3xl">
            {course.category ? (
              <span
                className="inline-flex rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-white"
                style={{ backgroundColor: LMS_TOKENS.purple }}
              >
                {course.category}
              </span>
            ) : null}
            <h1 className="mt-4 text-3xl font-bold leading-tight tracking-tight text-white sm:text-5xl">
              {course.title}
            </h1>
            {course.summary ? (
              <p className="mt-4 text-lg leading-8 text-white/70">{course.summary}</p>
            ) : null}

            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm text-white/80">
              <Stars rating={course.rating} />
              <span className="inline-flex items-center gap-2">
                <BookOpenCheck className="size-4" style={{ color: LMS_TOKENS.green }} aria-hidden="true" />
                {course.lessons_count} {course.lessons_count === 1 ? "lesson" : "lessons"}
              </span>
              <span className="inline-flex items-center gap-2">
                <Clock3 className="size-4" style={{ color: LMS_TOKENS.green }} aria-hidden="true" />
                {formatDuration(course.duration_minutes)}
              </span>
              <span className="inline-flex items-center gap-2">
                <BarChart3 className="size-4" style={{ color: LMS_TOKENS.green }} aria-hidden="true" />
                {LEVEL_LABELS[course.level] ?? course.level}
              </span>
              <span className="inline-flex items-center gap-2">
                <Users className="size-4" style={{ color: LMS_TOKENS.green }} aria-hidden="true" />
                Taught by {course.instructor_name}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* ===== Body ===== */}
      <section className="py-12 lg:py-16">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 sm:px-6 lg:grid-cols-[1fr_380px] lg:px-8">
          <div>
            {/* Cover only. Lesson videos and files stay inside the course player after enrolment. */}
            <div className="overflow-hidden rounded-3xl">
              <div className="relative aspect-video w-full overflow-hidden rounded-3xl" style={{ backgroundColor: LMS_TOKENS.navySolid }}>
                <TemplateImage src={course.image} alt={`${course.title} cover`} priority />
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-[#140342]/70 px-6 text-center">
                  <span
                    className="grid size-16 place-items-center rounded-full text-white"
                    style={{ backgroundColor: LMS_TOKENS.purple }}
                  >
                    <Lock className="size-7" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-lg font-bold text-white">
                      {isEnrolled ? "You are enrolled" : "Lessons are locked"}
                    </p>
                    <p className="mt-1 text-sm text-white/70">
                      {isEnrolled
                        ? "Open the course to watch lessons and download materials."
                        : signedIn
                          ? "Enroll with this account to unlock the lessons. You do not need a new account."
                          : "Create a learner account to enroll. Course materials stay hidden until you do."}
                    </p>
                  </div>
                  {isEnrolled ? (
                    <Button
                      asChild
                      className="h-11 rounded-lg px-6 font-medium text-white"
                      style={{ backgroundColor: LMS_TOKENS.purple }}
                    >
                      <Link href={`/learn/courses/${course.id}`}>Continue learning</Link>
                    </Button>
                  ) : signedIn ? (
                    <Button
                      type="button"
                      disabled={enroll.isPending}
                      onClick={() => enroll.mutate()}
                      className="h-11 rounded-lg px-6 font-medium text-white"
                      style={{ backgroundColor: LMS_TOKENS.purple }}
                    >
                      {enroll.isPending ? "Enrolling…" : "Enroll in this course"}
                    </Button>
                  ) : (
                    <Button
                      asChild
                      className="h-11 rounded-lg px-6 font-medium text-white"
                      style={{ backgroundColor: LMS_TOKENS.purple }}
                    >
                      <Link href={`${REGISTER_HREF}?course_id=${encodeURIComponent(course.id)}`}>
                        Register to enroll
                      </Link>
                    </Button>
                  )}
                </div>
              </div>
            </div>

            {/* Overview */}
            <div className="mt-12">
              <h2 className="text-2xl font-bold tracking-tight" style={{ color: LMS_TOKENS.navy }}>
                About this course
              </h2>
              <div className="mt-4 space-y-4 text-[15px] leading-8" style={{ color: LMS_TOKENS.muted }}>
                {(course.description || course.summary || "This course is part of the published learning catalog. Register to access every lesson and track your progress.")
                  .split("\n")
                  .filter(Boolean)
                  .map((paragraph, index) => (
                    <p key={index}>{paragraph}</p>
                  ))}
              </div>
            </div>

            {/* Curriculum */}
            <div className="mt-12">
              <div className="flex items-center justify-between">
                <h2 className="text-2xl font-bold tracking-tight" style={{ color: LMS_TOKENS.navy }}>
                  Course content
                </h2>
                <span className="inline-flex items-center gap-2 text-sm" style={{ color: LMS_TOKENS.muted }}>
                  <Layers className="size-4" aria-hidden="true" />
                  {course.lessons.length} {course.lessons.length === 1 ? "lesson" : "lessons"}
                </span>
              </div>
              <div className="mt-5 space-y-3">
                {course.lessons.length === 0 ? (
                  <p className="rounded-2xl border p-6 text-sm" style={{ borderColor: LMS_TOKENS.border, color: LMS_TOKENS.muted }}>
                    Lessons for this course will appear here once published.
                  </p>
                ) : (
                  course.lessons.map((lesson, index) => (
                    <LessonRow key={lesson.id} lesson={lesson} index={index} />
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Sidebar */}
          <aside>
            <div className="lg:sticky lg:top-28">
              <div
                className="overflow-hidden rounded-3xl border shadow-[0_20px_50px_-24px_rgba(20,3,66,0.35)]"
                style={{ borderColor: LMS_TOKENS.border }}
              >
                <div className="relative aspect-[16/10]" style={{ backgroundColor: LMS_TOKENS.lavender }}>
                  <TemplateImage src={course.image} alt={`${course.title} cover`} />
                </div>
                <div className="p-6">
                  <div className="flex items-baseline gap-2">
                    <span className="text-3xl font-bold" style={{ color: LMS_TOKENS.navy }}>
                      Free
                    </span>
                    <span className="text-sm font-medium" style={{ color: LMS_TOKENS.muted }}>
                      to enroll
                    </span>
                  </div>
                  {isEnrolled ? (
                    <Button
                      asChild
                      className="mt-5 h-13 w-full rounded-lg text-[15px] font-medium text-white shadow-lg"
                      style={{ backgroundColor: LMS_TOKENS.purple, boxShadow: "0 16px 32px rgba(100,64,251,0.3)" }}
                    >
                      <Link href={`/learn/courses/${course.id}`}>
                        Continue learning
                        <ArrowRight className="size-4" aria-hidden="true" />
                      </Link>
                    </Button>
                  ) : signedIn ? (
                    <Button
                      type="button"
                      disabled={enroll.isPending}
                      onClick={() => enroll.mutate()}
                      className="mt-5 h-13 w-full rounded-lg text-[15px] font-medium text-white shadow-lg"
                      style={{ backgroundColor: LMS_TOKENS.purple, boxShadow: "0 16px 32px rgba(100,64,251,0.3)" }}
                    >
                      {enroll.isPending ? "Enrolling…" : "Enroll in this course"}
                      <ArrowRight className="size-4" aria-hidden="true" />
                    </Button>
                  ) : (
                    <Button
                      asChild
                      className="mt-5 h-13 w-full rounded-lg text-[15px] font-medium text-white shadow-lg"
                      style={{ backgroundColor: LMS_TOKENS.purple, boxShadow: "0 16px 32px rgba(100,64,251,0.3)" }}
                    >
                      <Link href={`${REGISTER_HREF}?course_id=${encodeURIComponent(course.id)}`}>
                        Enroll now
                        <ArrowRight className="size-4" aria-hidden="true" />
                      </Link>
                    </Button>
                  )}

                  {/* Only offered to a visitor who is not signed in — for
                      anyone else this link would end their session. */}
                  {!signedIn ? (
                    <Button
                      asChild
                      variant="outline"
                      className="mt-3 h-13 w-full rounded-lg text-[15px] font-medium"
                      style={{ borderColor: LMS_TOKENS.border, color: LMS_TOKENS.navy }}
                    >
                      <Link href={LOGIN_HREF}>I already have an account</Link>
                    </Button>
                  ) : null}

                  {signedIn && !isEnrolled ? (
                    <p className="mt-3 text-center text-[13px]" style={{ color: LMS_TOKENS.muted }}>
                      Uses the account you are already signed in with, including if you are already in another course.
                    </p>
                  ) : null}

                  <div className="mt-6 border-t pt-6" style={{ borderColor: LMS_TOKENS.border }}>
                    <p className="text-xs font-bold uppercase tracking-[0.18em]" style={{ color: LMS_TOKENS.navy }}>
                      This course includes
                    </p>
                    <ul className="mt-4 space-y-3">
                      {included.map((item) => (
                        <li key={item.label} className="flex items-center gap-3 text-[15px]" style={{ color: LMS_TOKENS.muted }}>
                          <item.icon className="size-4 shrink-0" style={{ color: LMS_TOKENS.purple }} aria-hidden="true" />
                          {item.label}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>

              {/* Instructor */}
              <div
                className="mt-6 rounded-3xl border p-6"
                style={{ borderColor: LMS_TOKENS.border }}
              >
                <p className="text-xs font-bold uppercase tracking-[0.18em]" style={{ color: LMS_TOKENS.navy }}>
                  Instructor
                </p>
                <div className="mt-4 flex items-center gap-4">
                  <div className="relative size-14 shrink-0 overflow-hidden rounded-full" style={{ backgroundColor: LMS_TOKENS.lavender }}>
                    <TemplateImage src={course.instructor_image} alt={course.instructor_name} sizes="56px" />
                  </div>
                  <div>
                    <p className="text-base font-bold" style={{ color: LMS_TOKENS.navy }}>
                      {course.instructor_name}
                    </p>
                    <p className="text-sm" style={{ color: LMS_TOKENS.purple }}>
                      {course.instructor_role}
                    </p>
                  </div>
                </div>
                <p className="mt-4 text-sm leading-7" style={{ color: LMS_TOKENS.muted }}>
                  {course.instructor_bio}
                </p>
              </div>
            </div>
          </aside>
        </div>
      </section>

      {/* ===== Ratings & reviews ===== */}
      <section className="py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <CourseReviews courseId={course.id} />
        </div>
      </section>

      {/* ===== Related ===== */}
      {course.related.length > 0 ? (
        <section className="py-16" style={{ backgroundColor: LMS_TOKENS.lightBg }}>
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex items-end justify-between">
              <h2 className="text-2xl font-bold tracking-tight sm:text-3xl" style={{ color: LMS_TOKENS.navy }}>
                Related courses
              </h2>
              <Link
                href="/courses"
                className="inline-flex items-center gap-2 text-[15px] font-bold transition hover:gap-3"
                style={{ color: LMS_TOKENS.purple }}
              >
                View all
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </div>
            <div className="mt-8 grid gap-7 sm:grid-cols-2 lg:grid-cols-3">
              {course.related.map((related) => (
                <CourseCard key={related.id} course={related} />
              ))}
            </div>
          </div>
        </section>
      ) : null}
    </>
  );
}
