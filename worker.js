export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const githubToken = env.GITHUB_PAT;
    const repo = "Burhan220/yt_auto";

    if (!githubToken && url.pathname.startsWith("/api/")) {
      return json({ error: "GITHUB_PAT غير مضاف في Variables and Secrets" }, 500);
    }

    const ghHeaders = {
      Authorization: `Bearer ${githubToken}`,
      Accept: "application/vnd.github.v3+json",
      "User-Agent": "yt-auto-worker",
    };

    // 1) بدء التوليد
    if (url.pathname === "/api/generate" && request.method === "POST") {
      try {
        const body = await request.json();
        const topic = (body.topic || "AUTO").trim();
        const t0 = Date.now();

        const dispatchRes = await fetch(
          `https://api.github.com/repos/${repo}/actions/workflows/auto_short.yml/dispatches`,
          {
            method: "POST",
            headers: { ...ghHeaders, "Content-Type": "application/json" },
            body: JSON.stringify({ ref: "main", inputs: { topic } }),
          }
        );

        if (!dispatchRes.ok) {
          const err = await dispatchRes.text();
          return json({ error: `GitHub API ${dispatchRes.status}: ${err}` }, dispatchRes.status);
        }

        // البحث عن التشغيل الجديد خلال 10 ثوانٍ
        let runId = null;
        for (let i = 0; i < 5; i++) {
          await new Promise((r) => setTimeout(r, 2000));
          const runsRes = await fetch(
            `https://api.github.com/repos/${repo}/actions/workflows/auto_short.yml/runs?per_page=5`,
            { headers: ghHeaders }
          );
          if (runsRes.ok) {
            const data = await runsRes.json();
            const match = (data.workflow_runs || []).find(
              (r) => new Date(r.created_at).getTime() >= t0 - 5000
            );
            if (match) {
              runId = match.id;
              break;
            }
          }
        }

        return json({ run_id: runId || "latest" });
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
          : `https://api.github.com/repos/${repo}/actions/workflows/auto_short.yml/runs?per_page=1`;

      const res = await fetch(apiUrl, { headers: ghHeaders });
      if (!res.ok) return json({ error: `GitHub API ${res.status}` }, res.status);

      const data = await res.json();
      const run = runId && runId !== "latest" ? data : data.workflow_runs?.[0];
      if (!run) return json({ status: "not_found" }, 404);

      return json({
        status: run.status,        // queued | in_progress | completed
        conclusion: run.conclusion, // success | failure | null
        run_id: run.id,
      });
    }

    // 3) تنزيل الفيديو
    if (url.pathname === "/api/download" && request.method === "GET") {
      const runId = url.searchParams.get("run_id");
      if (!runId || runId === "latest") {
        return new Response("رقم التشغيل غير صالح", { status: 400 });
      }

      const artRes = await fetch(
        `https://api.github.com/repos/${repo}/actions/runs/${runId}/artifacts`,
        { headers: ghHeaders }
      );
      if (!artRes.ok) return new Response(`فشل جلب الملفات: ${artRes.status}`, { status: artRes.status });

      const artData = await artRes.json();
      if (!artData.artifacts?.length) {
        return new Response("لم يتم العثور على الفيديو.", { status: 404 });
      }

      const artifact = artData.artifacts[0];
      const zipRes = await fetch(
        `https://api.github.com/repos/${repo}/actions/artifacts/${artifact.id}/zip`,
        { headers: ghHeaders, redirect: "follow" }
      );
      if (!zipRes.ok) return new Response(`فشل التنزيل: ${zipRes.status}`, { status: zipRes.status });

      return new Response(zipRes.body, {
        headers: {
          "Content-Type": "application/zip",
          "Content-Disposition": `attachment; filename="short_${runId}.zip"`,
        },
      });
    }

    // 4) ملفات الواجهة
    return env.ASSETS.fetch(request);
  },
};

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}
