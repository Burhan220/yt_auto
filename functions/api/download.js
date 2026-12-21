export async function onRequestGet(context) {
    const { request, env } = context;
    const url = new URL(request.url);
    const runId = url.searchParams.get('run_id');
    const githubToken = env.GITHUB_PAT;

    const artifactsUrl = `https://api.github.com/repos/Burhan220/yt_auto/actions/runs/${runId}/artifacts`;
    const response = await fetch(artifactsUrl, {
        headers: { 'Authorization': `Bearer ${githubToken}` }
    });
    const data = await response.json();
    if (!data.artifacts || data.artifacts.length === 0) {
        return new Response('لم يتم العثور على الفيديو.', { status: 404 });
    }

    const artifact = data.artifacts[0];
    const downloadUrl = `https://api.github.com/repos/Burhan220/yt_auto/actions/artifacts/${artifact.id}/zip`;
    const zipResponse = await fetch(downloadUrl, {
        headers: { 'Authorization': `Bearer ${githubToken}` }
    });

    return new Response(zipResponse.body, {
        headers: {
            'Content-Type': 'application/zip',
            'Content-Disposition': `attachment; filename="short_${runId}.zip"`
        }
    });
}
