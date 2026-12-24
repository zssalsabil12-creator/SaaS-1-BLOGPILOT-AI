export interface LlmsTxtLink {
  title: string;
  url: string;
  description?: string;
}

export interface LlmsTxtSection {
  title: string;
  description?: string;
  links: LlmsTxtLink[];
}

export interface LlmsTxtInput {
  siteName: string;
  description: string;
  baseUrl: string;
  details?: string;
  sections: LlmsTxtSection[];
}

export interface LlmsTxtValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  siteName: string | null;
  linkCount: number;
  sectionCount: number;
}

export function generateLlmsTxt(_input: LlmsTxtInput): string {
  return '';
}

export function validateLlmsTxt(_markdown: string): LlmsTxtValidationResult {
  return {
    valid: true,
    errors: [],
    warnings: [],
    siteName: null,
    linkCount: 0,
    sectionCount: 0,
  };
}
