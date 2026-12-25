const startOf = view => view.default ?? (view.options ? view.options[0]?.value : false);
/** Each view switch as it first stands. */
export const startingView = views => Object.fromEntries(views.map(view => [view.id, startOf(view)]));
