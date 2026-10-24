/**
 * ESLint rule: `local/no-raw-script-tag`
 *
 * Bans raw <script> elements in JSX *unless* they are data-block JSON-LD
 * (type="application/ld+json"), which is the only script usage that is safe
 * and supported inside React components in this project.
 *
 * Why this rule exists:
 * React 19 warns "Encountered a script tag while rendering React component"
 * for any script React must CREATE on the client, and scripts inside
 * components are never executed by React on the client. The only reliable
 * ways to load executable scripts in this codebase are next/script or the
 * native DOM. JSON-LD is exempt because React 19.2 recognizes it as a
 * data block (isScriptDataBlock) and never executes it.
 *
 * Message includes the file/line so the fix is obvious.
 */
'use strict';

const DATA_BLOCK_TYPES = new Set(['application/ld+json']);

module.exports = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Disallow raw <script> tags in JSX except JSON-LD data blocks (use next/script or the DOM instead)',
    },
    schema: [],
    messages: {
      rawScript:
        'Raw <script> in JSX is banned. Scripts inside React components are never executed on the client and trigger React 19\'s "Encountered a script tag" warning. Use next/script, dangerouslySetInnerHTML data blocks (JSON-LD), or move the code to a separate file loaded via the DOM. JSON-LD (type="application/ld+json") is the allowed exception.',
    },
  },

  create(context) {
    return {
      JSXElement(node) {
        const name = node.openingElement.name;
        if (!name || name.type !== 'JSXIdentifier' || name.name !== 'script') {
          return;
        }

        const attrs = node.openingElement.attributes || [];
        const typeAttr = attrs.find(
          (a) =>
            a.type === 'JSXAttribute' &&
            a.name &&
            a.name.name === 'type' &&
            a.value &&
            a.value.type === 'Literal' &&
            typeof a.value.value === 'string'
        );

        if (typeAttr && DATA_BLOCK_TYPES.has(String(typeAttr.value.value).toLowerCase())) {
          return; // JSON-LD data block — safe and allowed
        }

        context.report({
          node,
          messageId: 'rawScript',
        });
      },
    };
  },
};
