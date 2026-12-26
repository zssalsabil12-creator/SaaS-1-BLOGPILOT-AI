import type { Prisma } from '@prisma/client';

export type ArticleListFilters = {
  userId: string;
  memberSiteIds?: string[] | null;
  siteId?: string;
  status?: 'DRAFT' | 'PUBLISHED' | 'SCHEDULED';
  query?: string;
};

/**
 * Builds article-list filters without allowing search terms to replace tenant
 * scope. Every optional filter is ANDed with the authenticated scope.
 */
export function buildArticleListWhere(filters: ArticleListFilters): Prisma.ArticleWhereInput {
  const clauses: Prisma.ArticleWhereInput[] = [];

  if (filters.siteId) {
    clauses.push({ userId: filters.userId, siteId: filters.siteId });
  } else if (filters.memberSiteIds) {
    clauses.push({
      OR: [
        { userId: filters.userId },
        { siteId: { in: filters.memberSiteIds } },
      ],
    });
  } else {
    clauses.push({ userId: filters.userId });
  }

  if (filters.status) clauses.push({ status: filters.status });

  const query = filters.query?.trim();
  if (query) {
    clauses.push({
      OR: [
        { title: { contains: query } },
        { content: { contains: query } },
        { targetKeyword: { contains: query } },
      ],
    });
  }

  return clauses.length === 1 ? clauses[0] : { AND: clauses };
}
