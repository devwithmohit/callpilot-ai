import { getDatabase } from "./config";
import { DEFAULT_MY_PLAYBOOK, type MyPlaybook } from "@/lib/sales-hud";

interface DbMyPlaybook {
  id: string;
  professional_intro: string;
  technical_background: string;
  verified_skills?: string;
  services_offered: string;
  target_industries: string;
  ideal_client_profile: string;
  value_proposition: string;
  pricing_conditions: string;
  scope_limitations: string;
  delivery_capabilities: string;
  delivery_timelines: string;
  portfolio_projects: string;
  verified_case_studies: string;
  previous_experience?: string;
  faqs: string;
  common_objections: string;
  trial_options: string;
  never_promise_claims: string;
  updated_at: number;
}

function mapPlaybookRow(row: DbMyPlaybook): MyPlaybook {
  return {
    id: row.id,
    professionalIntro: row.professional_intro ?? "",
    technicalBackground: row.technical_background ?? "",
    verifiedSkills: row.verified_skills ?? "",
    servicesOffered: row.services_offered ?? "",
    targetIndustries: row.target_industries ?? "",
    idealClientProfile: row.ideal_client_profile ?? "",
    valueProposition: row.value_proposition ?? "",
    pricingConditions: row.pricing_conditions ?? "",
    scopeLimitations: row.scope_limitations ?? "",
    deliveryCapabilities: row.delivery_capabilities ?? "",
    deliveryTimelines: row.delivery_timelines ?? "",
    portfolioProjects: row.portfolio_projects ?? "",
    verifiedCaseStudies: row.verified_case_studies ?? "",
    previousExperience: row.previous_experience ?? "",
    faqs: row.faqs ?? "",
    commonObjections: row.common_objections ?? "",
    trialOptions: row.trial_options ?? "",
    neverPromiseClaims: row.never_promise_claims ?? "",
    updatedAt: row.updated_at ?? 0,
    myServiceOffer: row.services_offered ?? "",
    hardScopeLimits: row.scope_limitations || row.never_promise_claims || "",
    proofPoints: row.verified_case_studies || row.portfolio_projects || "",
  };
}

export async function getMyPlaybook(): Promise<MyPlaybook> {
  const db = await getDatabase();
  const rows = await db.select<DbMyPlaybook[]>(
    "SELECT * FROM my_playbook WHERE id = 'default' LIMIT 1"
  );
  if (rows.length === 0) {
    return { ...DEFAULT_MY_PLAYBOOK };
  }
  return mapPlaybookRow(rows[0]);
}

export async function saveMyPlaybook(playbook: MyPlaybook): Promise<MyPlaybook> {
  const db = await getDatabase();
  const updatedAt = Date.now();
  const servicesOffered =
    playbook.servicesOffered || playbook.myServiceOffer || "";
  const scopeLimitations =
    playbook.scopeLimitations || playbook.hardScopeLimits || "";
  const verifiedCaseStudies =
    playbook.verifiedCaseStudies || playbook.proofPoints || "";

  await db.execute(
    `INSERT INTO my_playbook (
      id, professional_intro, technical_background, verified_skills, services_offered,
      target_industries, ideal_client_profile, value_proposition,
      pricing_conditions, scope_limitations, delivery_capabilities,
      delivery_timelines, portfolio_projects, verified_case_studies,
      previous_experience, faqs, common_objections, trial_options,
      never_promise_claims, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      professional_intro = excluded.professional_intro,
      technical_background = excluded.technical_background,
      verified_skills = excluded.verified_skills,
      services_offered = excluded.services_offered,
      target_industries = excluded.target_industries,
      ideal_client_profile = excluded.ideal_client_profile,
      value_proposition = excluded.value_proposition,
      pricing_conditions = excluded.pricing_conditions,
      scope_limitations = excluded.scope_limitations,
      delivery_capabilities = excluded.delivery_capabilities,
      delivery_timelines = excluded.delivery_timelines,
      portfolio_projects = excluded.portfolio_projects,
      verified_case_studies = excluded.verified_case_studies,
      previous_experience = excluded.previous_experience,
      faqs = excluded.faqs,
      common_objections = excluded.common_objections,
      trial_options = excluded.trial_options,
      never_promise_claims = excluded.never_promise_claims,
      updated_at = excluded.updated_at`,
    [
      "default",
      playbook.professionalIntro ?? "",
      playbook.technicalBackground ?? "",
      playbook.verifiedSkills ?? "",
      servicesOffered,
      playbook.targetIndustries ?? "",
      playbook.idealClientProfile ?? "",
      playbook.valueProposition ?? "",
      playbook.pricingConditions ?? "",
      scopeLimitations,
      playbook.deliveryCapabilities ?? "",
      playbook.deliveryTimelines ?? "",
      playbook.portfolioProjects ?? "",
      verifiedCaseStudies,
      playbook.previousExperience ?? "",
      playbook.faqs ?? "",
      playbook.commonObjections ?? "",
      playbook.trialOptions ?? "",
      playbook.neverPromiseClaims ?? "",
      updatedAt,
    ]
  );

  return {
    ...playbook,
    id: "default",
    servicesOffered,
    scopeLimitations,
    verifiedCaseStudies,
    updatedAt,
    myServiceOffer: servicesOffered,
    hardScopeLimits: scopeLimitations || playbook.neverPromiseClaims,
    proofPoints: verifiedCaseStudies || playbook.portfolioProjects,
  };
}
