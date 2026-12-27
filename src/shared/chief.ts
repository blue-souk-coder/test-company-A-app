/** The assistant's name and title. To rename the assistant, change the name here and nowhere else. */
export const CHIEF: { name: string; title: string } = { name: 'Sunday', title: 'Chief of Staff' }
/** For a first meeting, and wherever the name alone could be taken for the day of the week. */
export const named = () => `${CHIEF.name}, your ${CHIEF.title}`
