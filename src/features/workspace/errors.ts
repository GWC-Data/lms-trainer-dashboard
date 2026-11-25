export function getApiErrorMessage(cause: unknown, fallback = 'Unable to complete this request.'): string {
  const error = cause as {response?:{data?:{message?:string;error?:{details?:{message:string}[]}}};message?:string};
  const data=error.response?.data;
  return [data?.message,...(data?.error?.details??[]).map(item=>item.message)].filter(Boolean).join(': ') || error.message || fallback;
}
