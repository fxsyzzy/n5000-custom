# Compare individual connections before grouping. Never treat vanished flows as negative traffic.
BEGIN {
    while ((getline l < prev)>0) {split(l,a,"\t");old[a[1]]=a[2];reply[a[1]]=a[3]}
    close(prev)
    for(j=1;j<=2;j++){
        f=dir (j==1?"/ipmap.tsv":"/ipmap_live.tsv")
        while ((getline l < f)>0){split(l,a,"\t");host[a[1]]=a[2];cat[a[1]]=a[3]}
        close(f)
    }
}
function delta(x,y,maxb, d){
    d=x-y
    if(d<0) return 0
    # Ignore corrupt offload jumps; never guess a wrap-around amount.
    return d<=maxb ? d : 0
}
$1=="ipv4" && ($3=="tcp"||$3=="udp"){
    n=0;b[1]=b[2]=-1;src=dst=sp=dp=""
    for(i=1;i<=NF;i++){
        if($i~/^src=/){n++;if(n==1) src=substr($i,5)}
        if(n==1 && $i~/^dst=/) dst=substr($i,5)
        if(n==1 && $i~/^sport=/) sp=substr($i,7)
        if(n==1 && $i~/^dport=/) dp=substr($i,7)
        if($i~/^bytes=/) b[n]=substr($i,7)+0
    }
    if(src!~/^192\.168\.(88|89)\./ || dst~/^(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.|127\.|169\.254\.|22[4-9]\.|23[0-9]\.|255\.)/ || b[1]<0 || b[2]<0) next
    k=$3 ":" src ":" sp ":" dst ":" dp
    printf "%s\t%.0f\t%.0f\n",k,b[1],b[2] > snap
    if(!ready) next
    size=delta(b[1],old[k]+0,tx)+delta(b[2],reply[k]+0,rx)
    if(size<=0) next
    domain=host[dst]; if(domain==""||domain=="unknown") domain="unknown"
    kind=cat[dst]; if(kind=="") kind="other"
    key=src "\t" kind "\t" domain
    sums[key]+=size
}
END {for(key in sums) printf "%s\t%.0f\n",key,sums[key]}
