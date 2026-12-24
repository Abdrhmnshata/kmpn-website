/** The pages behind sign-in; only these may be asked for as the page to open after it. */
const PRIVATE = /^\/(portal|admin|team|partner)(?=[/?#]|$)/;

export const isPrivatePath = (path: string | null | undefined): path is string => PRIVATE.test(path ?? "");
