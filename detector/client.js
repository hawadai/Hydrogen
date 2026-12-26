// Use directly in a browser or import into the website's frontend.
export async function analyzeMedia(file, {baseUrl="", samples=8, signal}={}) {
  const body = new FormData();
  body.append("file", file);
  const response = await fetch(baseUrl.replace(/\/$/,"")+"/analyze?samples="+encodeURIComponent(samples), {
    method:"POST", body, signal
  });
  const report = await response.json();
  if (!response.ok) throw new Error(typeof report.detail==="string" ? report.detail : "Scan failed ("+response.status+")");
  return report;
}
