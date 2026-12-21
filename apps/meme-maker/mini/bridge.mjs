export async function limit(task, ms) {
  let timer
  try {
    return await Promise.race([task,new Promise((_,reject) => {
      timer=setTimeout(()=>reject(Error('响应超时')),ms)
    })])
  } finally { clearTimeout(timer) }
}

export async function version(xhs) {
  function read(options) {
    const v=options?.miniToolEnv?.buildVersion
    return /^[1-9]\d{6,}$/.test(String(v)) && Number.isSafeInteger(Number(v)) ? Math.floor(Number(v)/1000) : 0
  }
  const sync=read(xhs?.launchOptions)
  if (sync) return sync
  try { return read(await limit(xhs.miniTool.getLaunchOptions(),1800)) } catch { return 0 }
}

export async function album(xhs, url, enabled) {
  const api=xhs?.miniTool, build=await version(xhs)
  if (!api?.saveImageToPhotosAlbum || build<9420)
    throw Error('请在新版小红书里打开并保存')
  if (!url.startsWith('data:image/jpeg;base64,') || url.length<64) throw Error('图片生成失败，请重试')
  const result=await limit(api.saveImageToPhotosAlbum({filePath:url}),45000)
  if (result?.errMsg!=='saveImageToPhotosAlbum:ok' || result.errCode)
    throw Error('保存未成功，请检查相册权限')
  return !!enabled && build>=9533 && typeof api.rewardAuthor==='function'
}

export async function pick(xhs, fallback, build) {
  const api=xhs?.miniTool
  if (typeof api?.chooseMedia!=='function' || build && build<9590) return fallback()
  if (!build) build=await version(xhs)
  if (!build) throw Error('请重新打开小工具后选图')
  if (build<9590) return fallback()
  try {
    const res=await limit(api.chooseMedia({mediaTypes:['image'],minSelectCount:1,maxSelectCount:1}),120000)
    return res.tempFiles?.[0]?.tempFilePath
  } catch(e) {
    if (e.errCode===10002) return fallback()
    throw e
  }
}

export async function post(xhs,url) {
  if (typeof xhs?.miniTool?.postNote!=='function') throw Error('请在小红书里打开，可先保存到相册')
  await limit(xhs.miniTool.postNote({mediaInfo:{image_resources:[{url}]}}),30000)
}
