export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const githubToken = env.GITHUB_PAT;
    const repo = "Burhan220/yt_auto";

    if (!githubToken && url.pathname.startsWith("/api/")) {
      return json({ error: "GITHUB_PAT غير مضاف" }, 500);
    }

    const ghHeaders = {
      Authorization: `Bearer ${githubToken}`,
      Accept: "application/vnd.github.v3+json",
      "User-Agent": "yt-auto-worker",
    };

    // 1) بدء التوليد: يُرجع run_id فوراً دون انتظار
    if (url.pathname === "/api/generate" && request.method === "POST") {
      try {
        const body = await request.json();
        const topic = (body.topic || "AUTO").trim();

        const dispatchRes = await fetch(
          `https://api.github.com/repos/${repo}/actions/workflows/auto_short.yml/dispatches`,
          {
            method: "POST",
            headers: { ...ghHeaders, "Content-Type": "application/json" },
            body: JSON.stringify({
              ref: "main",
              inputs: { topic },
              return_run_details: true, // ✅ يرجع run_id مباشرة
            }),
          }
        );

        if (!dispatchRes.ok) {
          const err = await dispatchRes.text();
          return json({ error: `GitHub API ${dispatchRes.status}: ${err}` }, dispatchRes.status);
        }

        const data = await dispatchRes.json();
        const runId = data.workflow_run_id || data.run_id;

        if (!runId) {
          return json({ error: "لم يتم إرجاع run_id" }, 502);
        }

        return json({ run_id: runId });
      } catch (e) {
        return json({ error: e.message }, 500);
      }
    }

    // 2) حالة التشغيل (يُستدعى من المتصفح)
    if (url.pathname === "/api/status" && request.method === "GET") {
      const runId = url.searchParams.get("run_id");
      if (!runId || runId === "latest") {
        return json({ error: "رقم التشغيل غير صالح" }, 400);
      }

      const res = await fetch(
        `https://api.github.com/repos/${repo}/actions/runs/${runId}`,
        { headers: ghHeaders }
      );
      if (!res.ok) return json({ error: `GitHub API ${res.status}` }, res.status);

      const data = await res.json();
      return json({
        status: data.status,        // queued | in_progress | completed
        conclusion: data.conclusion, // success | failure | null
        run_id: data.id,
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

    return env.ASSETS.fetch(request);
  },
};

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}
