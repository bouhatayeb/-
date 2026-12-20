export type ContinentKey =
  | 'africa'
  | 'asia'
  | 'europe'
  | 'north_america'
  | 'south_america'
  | 'oceania';

export type GovernmentSystem =
  | 'presidential'
  | 'parliamentary'
  | 'semi_presidential'
  | 'constitutional_monarchy'
  | 'absolute_monarchy'
  | 'one_party'
  | 'theocratic'
  | 'transitional'
  | 'directorial';

export type UNStatus = 'member' | 'observer' | 'other';

export interface CountryEntry {
  code: string; // ISO 3166-1 alpha-2 (XK for Kosovo)
  nameAr: string;
  officialNameAr: string;
  nameEn: string;
  continent: ContinentKey;
  subregionAr: string;
  isArab?: boolean;
  capitalAr: string;
  currencyAr: string;
  currencyCode: string;
  languagesAr: string;
  system: GovernmentSystem;
  systemLabelAr: string;
  headOfStateTitleAr: string;
  headOfGovTitleAr: string;
  unStatus: UNStatus;
  populationApprox: number; // Approx population
  areaKm2: number;
  isoAlpha3: string;
  callingCode: string;
}

export interface LiveLeaderSummary {
  code: string;
  headOfState?: string;
  headOfStateTitle?: string;
  headOfStateStart?: string;
  headOfStateImage?: string;
  headOfStateBirth?: string;
  headOfStateParty?: string;
  headOfGov?: string;
  headOfGovTitle?: string;
  headOfGovStart?: string;
  headOfGovImage?: string;
  source: 'wikidata' | 'search';
  updatedAt: string;
}

export interface GroundedSource {
  title?: string;
  url: string;
}

export interface LeaderDossier {
  fullName: string;
  officialTitle: string;
  inOfficeSince: string;
  birthDateAndAge: string;
  birthPlace: string;
  politicalParty: string;
  termLengthAndLimits: string;
  howAssumedOffice: string;
  predecessor: string;
  educationAndCareer: string;
  biographyDetailed: string;
  keyPoliciesAndAchievements: string[];
  challengesAndCriticisms: string[];
  internationalStanding: string;
}

export interface HeadOfGovDossier {
  isSeparateRole: boolean;
  fullName: string;
  officialTitle: string;
  inOfficeSince: string;
  politicalParty: string;
  roleExplanation: string;
}

export interface CountryDossier {
  code: string;
  verifiedDate: string;
  summaryOverview: string;
  countryProfile: {
    officialFullName: string;
    capitalAndMainCities: string;
    geographyAndStrategicLocation: string;
    populationDetails: string;
    areaDetails: string;
    languagesAndDemographics: string;
    currencyAndEconomy: string;
    gdpEstimate: string;
    nationalDayAndIndependence: string;
    internationalMemberships: string;
  };
  politicalSystem: {
    systemType: string;
    constitutionSummary: string;
    executiveBranch: string;
    legislativeBranch: string;
    judicialBranch: string;
    electionOrSuccessionMechanism: string;
    actualPowersOfHeadOfState: string;
    checksAndBalances: string;
  };
  headOfState: LeaderDossier;
  headOfGovernment: HeadOfGovDossier;
  historicalContext: {
    briefHistory: string;
    modernTurningPoints: string[];
    currentGeopoliticalChallenges: string[];
    regionalAndGlobalAlliances: string;
  };
  recentDevelopments: string[];
  sources: GroundedSource[];
}

export interface ResearchMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  sources?: GroundedSource[];
  timestamp: string;
}

export interface SystemComparisonResult {
  countryA: string;
  countryB: string;
  executiveComparison: string;
  leadersSummary: {
    leaderA: string;
    leaderB: string;
    tenureComparison: string;
    leadershipStyleComparison: string;
  };
  constitutionalDifferences: string[];
  powerBalanceComparison: string;
  economicAndDemographicComparison: string;
  bilateralRelations: string;
  sources: GroundedSource[];
}

export interface SyncStatus {
  syncedAt: string | null;
  count: number;
  source: string;
  error?: string;
}
