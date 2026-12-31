import { cleanMessageText, messageContentProblem } from "../_shared/sender-guard.ts";

export const TASK_TITLE_MAX = 150;
export const TASK_DESCRIPTION_MAX = 2000;
export const TASK_UNIT_MAX = 120;
export const TASK_MEMBERS_MAX = 500;

/**
 * Task text is emailed and pushed to the people it is assigned to, so it is
 * tidied and bounded like any other message a church login sends.
 * Returns the cleaned text, or the reason it can't be used.
 */
export function taskText(
  input: { title: unknown; description: unknown; unit_name: unknown },
  senderIsAdmin: boolean,
): { title: string; description: string | null; unit_name: string; problem: string | null } {
  const title = cleanMessageText(input.title, false);
  const description = cleanMessageText(input.description, true);
  const unit_name = cleanMessageText(input.unit_name, false);
  let problem: string | null = null;
  if (!title) problem = "title is required";
  else if (!unit_name) problem = "unit_name is required";
  else if (title.length > TASK_TITLE_MAX) problem = `The title can be up to ${TASK_TITLE_MAX} characters.`;
  else if (description.length > TASK_DESCRIPTION_MAX) problem = `The description can be up to ${TASK_DESCRIPTION_MAX} characters.`;
  else if (unit_name.length > TASK_UNIT_MAX) problem = "The unit name is too long.";
  else {
    const content = messageContentProblem(`${title}\n${description}`, senderIsAdmin, "texts");
    if (content) problem = content.replace(/\btexts\b/g, "tasks").replace(/^Texts\b/, "Tasks");
  }
  return { title, description: description || null, unit_name, problem };
}
