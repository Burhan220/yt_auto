export async function onRequestGet(context) {
    const { request, env } = context;
    const url = new URL(request.url);
    const runId = url.searchParams.get('run_id');
    const githubToken = env.GITHUB_PAT;

    const apiUrl = runId && runId !== 'latest'
        ? `https://api.github.com/repos/Burhan220/yt_auto/actions/runs/${runId}`
        : `https://api.github.com/repos/Burhan220/yt_auto/actions/runs?per_page=1`;

    const response = await fetch(apiUrl, {
        headers: { 'Authorization': `Bearer ${githubToken}` }
    });
    const data = await response.json();
    const run = runId && runId !== 'latest' ? data : data.workflow_runs?.[0];

    if (!run) return new Response(JSON.stringify({ status: 'not_found' }), { status: 404 });

    return new Response(JSON.stringify({
        status: run.status,
        conclusion: run.conclusion,
        run_id: run.id,
    }), { status: 200 });
}
