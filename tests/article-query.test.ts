import { describe, expect, it } from 'vitest';
import { buildArticleListWhere } from '@/lib/articles/query';

describe('buildArticleListWhere', () => {
  it('keeps workspace tenant scope ANDed with all search fields', () => {
    expect(buildArticleListWhere({
      userId: 'owner-1',
      memberSiteIds: ['site-1', 'site-2'],
      query: 'microbiology',
    })).toEqual({
      AND: [
        {
          OR: [
            { userId: 'owner-1' },
            { siteId: { in: ['site-1', 'site-2'] } },
          ],
        },
        {
          OR: [
            { title: { contains: 'microbiology' } },
            { content: { contains: 'microbiology' } },
            { targetKeyword: { contains: 'microbiology' } },
          ],
        },
      ],
    });
  });

  it("keeps a personal user's scope when a search term is supplied", () => {
    expect(buildArticleListWhere({
      userId: 'user-1',
      query: 'SEO',
      status: 'DRAFT',
    })).toEqual({
      AND: [
        { userId: 'user-1' },
        { status: 'DRAFT' },
        {
          OR: [
            { title: { contains: 'SEO' } },
            { content: { contains: 'SEO' } },
            { targetKeyword: { contains: 'SEO' } },
          ],
        },
      ],
    });
  });

  it('binds explicit site queries to the owner and selected site', () => {
    expect(buildArticleListWhere({
      userId: 'owner-1',
      siteId: 'site-1',
      query: 'draft',
    })).toEqual({
      AND: [
        { userId: 'owner-1', siteId: 'site-1' },
        {
          OR: [
            { title: { contains: 'draft' } },
            { content: { contains: 'draft' } },
            { targetKeyword: { contains: 'draft' } },
          ],
        },
      ],
    });
  });

  it('ignores an empty query rather than creating an empty OR condition', () => {
    expect(buildArticleListWhere({ userId: 'user-1', query: '   ' }))
      .toEqual({ userId: 'user-1' });
  });
});
