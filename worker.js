export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const githubToken = env.GITHUB_PAT;
    const repo = "Burhan220/yt_auto";

    if (!githubToken && url.pathname.startsWith("/api/")) {
      return json({ error: "GITHUB_PAT غير مضاف في Variables and Secrets" }, 500);
    }

    // 1) بدء توليد الفيديو
    if (url.pathname === "/api/generate" && request.method === "POST") {
      try {
        const body = await request.json();
        const topic = (body.topic || "AUTO").trim();

        const dispatchRes = await fetch(
          `https://api.github.com/repos/${repo}/actions/workflows/auto_short.yml/dispatches`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${githubToken}`,
              Accept: "application/vnd.github.v3+json",
              "Content-Type": "application/json",
              "User-Agent": "yt-auto-worker",
            },
            body: JSON.stringify({ ref: "main", inputs: { topic } }),
          }
        );

        if (!dispatchRes.ok) {
          const err = await dispatchRes.text();
          return json({ error: `GitHub API ${dispatchRes.status}: ${err}` }, dispatchRes.status);
        }

        // انتظار قصير ثم جلب أحدث تشغيل
        await new Promise((r) => setTimeout(r, 2500));
        const runsRes = await fetch(
          `https://api.github.com/repos/${repo}/actions/runs?per_page=1`,
          {
            headers: {
              Authorization: `Bearer ${githubToken}`,
              Accept: "application/vnd.github.v3+json",
              "User-Agent": "yt-auto-worker",
            },
          }
        );
        const runsData = await runsRes.json();
        const runId = runsData.workflow_runs?.[0]?.id || "latest";
        return json({ run_id: runId });
      } catch (e) {
        return json({ error: e.message }, 500);
      }
    }

    // 2) حالة التشغيل
    if (url.pathname === "/api/status" && request.method === "GET") {
      const runId = url.searchParams.get("run_id");
      const apiUrl =
        runId && runId !== "latest"
          ? `https://api.github.com/repos/${repo}/actions/runs/${runId}`
          : `https://api.github.com/repos/${repo}/actions/runs?per_page=1`;

      const res = await fetch(apiUrl, {
        headers: {
          Authorization: `Bearer ${githubToken}`,
          Accept: "application/vnd.github.v3+json",
          "User-Agent": "yt-auto-worker",
        },
      });
      const data = await res.json();
      const run = runId && runId !== "latest" ? data : data.workflow_runs?.[0];
      if (!run) return json({ status: "not_found" }, 404);

      return json({
        status: run.status,
        conclusion: run.conclusion,
        run_id: run.id,
      });
    }

    // 3) تنزيل الفيديو
    if (url.pathname === "/api/download" && request.method === "GET") {
      const runId = url.searchParams.get("run_id");
      const artRes = await fetch(
        `https://api.github.com/repos/${repo}/actions/runs/${runId}/artifacts`,
        {
          headers: {
            Authorization: `Bearer ${githubToken}`,
            Accept: "application/vnd.github.v3+json",
            "User-Agent": "yt-auto-worker",
          },
        }
      );
      const artData = await artRes.json();
      if (!artData.artifacts?.length) {
        return new Response("لم يتم العثور على الفيديو.", { status: 404 });
      }
      const artifact = artData.artifacts[0];
      const zipRes = await fetch(
        `https://api.github.com/repos/${repo}/actions/artifacts/${artifact.id}/zip`,
        {
          headers: {
            Authorization: `Bearer ${githubToken}`,
            Accept: "application/vnd.github.v3+json",
            "User-Agent": "yt-auto-worker",
          },
        }
      );
      if (!zipRes.ok) {
        return new Response(`فشل تنزيل الملف: ${zipRes.status}`, { status: zipRes.status });
      }
      return new Response(zipRes.body, {
        headers: {
          "Content-Type": "application/zip",
          "Content-Disposition": `attachment; filename="short_${runId}.zip"`,
        },
      });
    }

    // 4) تقديم ملفات الواجهة
    return env.ASSETS.fetch(request);
  },
};

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}
