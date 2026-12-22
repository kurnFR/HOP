function signature_(body,key){
  return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature('HOP-team-v1\n'+body,key,Utilities.Charset.UTF_8));
}
