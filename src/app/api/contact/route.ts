import { NextResponse } from "next/server";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_FIELD_LENGTH = 5000;

type ContactSubmission = {
  name?: unknown;
  email?: unknown;
  phone?: unknown;
  country?: unknown;
  services?: unknown;
  project?: unknown;
  isAiInquiry?: unknown;
  isQuestionInquiry?: unknown;
  website?: unknown;
};

function cleanText(value: unknown, maxLength = MAX_FIELD_LENGTH) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function escapeHtml(value: string) {
  const entities: Record<string, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  };
  return value.replace(/[&<>"']/g, (character) => entities[character]);
}

export async function POST(request: Request) {
  let submission: ContactSubmission;

  try {
    submission = (await request.json()) as ContactSubmission;
  } catch {
    return NextResponse.json({ error: "Invalid form submission!" }, { status: 400 });
  }

  // Quietly accept honeypot submissions so bots don't learn whether they were filtered.
  if (cleanText(submission.website, 200)) {
    return NextResponse.json({ success: true });
  }

  const name = cleanText(submission.name, 120);
  const email = cleanText(submission.email, 254);
  const phone = cleanText(submission.phone, 80);
  const country = cleanText(submission.country, 120);
  const project = cleanText(submission.project);
  const isAiInquiry = submission.isAiInquiry === true;
  const isQuestionInquiry = submission.isQuestionInquiry === true;
  const services = Array.isArray(submission.services)
    ? submission.services
        .filter((service): service is string => typeof service === "string")
        .map((service) => cleanText(service, 100))
        .filter(Boolean)
        .slice(0, 12)
    : [];

  if (!name || !email || !EMAIL_PATTERN.test(email) || !phone || !project || (!isQuestionInquiry && !services.length)) {
    return NextResponse.json({ error: "Please check the required fields and try again!" }, { status: 400 });
  }

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.error("Contact form could not send: RESEND_API_KEY is not configured.");
    return NextResponse.json({ error: "The contact form is temporarily unavailable. Please email hello@relvodev.com" }, { status: 503 });
  }

  const safeName = escapeHtml(name);
  const safeEmail = escapeHtml(email);
  const safePhone = escapeHtml(phone);
  const safeServices = services.map(escapeHtml);
  const safeProject = escapeHtml(project);
  const subjectName = name.replace(/[\r\n]/g, " ").slice(0, 120);
  const text = [
    `Name: ${name}`,
    `Email: ${email}`,
    `Phone: ${phone}`,
    ...(country ? [`Country: ${country}`] : []),
    ...(!isQuestionInquiry ? [`Interested in: ${services.join(", ")}`] : []),
    ...(isAiInquiry ? ["Wanted AI powered service"] : []),
    "",
    isQuestionInquiry ? "Question:" : "About the project:",
    project,
  ].join("\n");
  const html = `
    <h2>${isQuestionInquiry ? "New question" : "New project inquiry"}</h2>
    <p><strong>Name:</strong> ${safeName}</p>
    <p><strong>Email:</strong> ${safeEmail}</p>
    <p><strong>Phone:</strong> ${safePhone}</p>
    ${country ? `<p><strong>Country:</strong> ${escapeHtml(country)}</p>` : ""}
    ${!isQuestionInquiry ? `<p><strong>Interested in:</strong> ${safeServices.join(", ")}</p>` : ""}
    ${isAiInquiry ? "<p><strong>Wanted AI powered service</strong></p>" : ""}
    <p><strong>${isQuestionInquiry ? "Question:" : "About the project:"}</strong></p>
    <p>${safeProject.replace(/\n/g, "<br>")}</p>
  `;

  const databaseUrl = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const databaseKey = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!databaseUrl || !databaseKey) {
    console.error("Contact form could not save: hosted database credentials are not configured.");
    return NextResponse.json({ error: "The contact form is temporarily unavailable. Please email hello@relvodev.com" }, { status: 503 });
  }

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: "Relvo Website <hello@relvodev.com>",
        to: ["hello@relvodev.com"],
        reply_to: email,
        subject: `${isQuestionInquiry ? "Question" : "Project inquiry"} from ${subjectName}`,
        text,
        html,
      }),
    });

    if (!response.ok) {
      const providerError = await response.text();
      console.error("Resend rejected contact form email:", response.status, providerError);
      return NextResponse.json({ error: "We couldn’t send your message. Please try again or email hello@relvodev.com" }, { status: 502 });
    }

    const requestRecord = {
      name,
      email,
      phone,
      country,
      request_type: isQuestionInquiry ? "Question" : isAiInquiry ? "AI Services" : "Project Inquiry",
      services,
      message: project,
    };
    const databaseHeaders = {
      apikey: databaseKey,
      ...(databaseKey.startsWith("eyJ") ? { Authorization: `Bearer ${databaseKey}` } : {}),
      "Content-Type": "application/json",
      Prefer: "return=minimal",
    };
    let saved = await fetch(`${databaseUrl}/rest/v1/aos_buyer_requests`, {
      method: "POST",
      headers: databaseHeaders,
      body: JSON.stringify(requestRecord),
      cache: "no-store",
    });
    if (!saved.ok) {
      let saveError = await saved.text();
      // Keep submissions flowing if the older table is missing only the newer
      // country column; the updated SQL adds it so future requests retain it.
      if (/country/i.test(saveError) && /column|schema cache|does not exist|could not find/i.test(saveError)) {
        const legacyRecord: Omit<typeof requestRecord, "country"> = {
          name, email, phone,
          request_type: requestRecord.request_type,
          services,
          message: project,
        };
        saved = await fetch(`${databaseUrl}/rest/v1/aos_buyer_requests`, {
          method: "POST", headers: databaseHeaders, body: JSON.stringify(legacyRecord), cache: "no-store",
        });
        if (!saved.ok) saveError = await saved.text();
      }
      if (!saved.ok) {
        console.error("Contact form email was sent, but the request could not be stored:", saved.status, saveError);
        return NextResponse.json({ error: "Your email was sent, but we couldn’t save your request. Please contact hello@relvodev.com." }, { status: 502 });
      }
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Contact form email request failed:", error);
    return NextResponse.json({ error: "We couldn’t send your message. Please try again or email hello@relvodev.com" }, { status: 502 });
  }
}
