import type {Locator} from '@playwright/test';

export async function chatAction(chat:Locator,name:string) {
  await chat.getByLabel('Conversation actions').click();
  await chat.getByRole('button',{name,exact:true}).click();
}
