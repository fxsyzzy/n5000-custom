//! N5000 supervisor. No external crates or listening sockets.
use std::{env, fs, io, process::{Command, Stdio}, thread, time::{Duration,Instant,SystemTime,UNIX_EPOCH}};
use std::collections::HashSet;
fn read(p:&str)->String{fs::read_to_string(p).unwrap_or_default()}
fn number(p:&str)->u64{read(p).trim().parse().unwrap_or(0)}
fn rate(n:u64,old:u64,dt:f64)->u64{
    if dt<=0.0 {0} else {(n.saturating_sub(old) as f64 / dt) as u64}
}
fn wan()->(u64,u64){
    (number("/sys/class/net/eth1/statistics/rx_bytes"),number("/sys/class/net/eth1/statistics/tx_bytes"))
}
fn available(s:&str)->u64{
    s.lines().find_map(|l|l.strip_prefix("MemAvailable:")?.split_whitespace().next()?.parse().ok()).unwrap_or(0)
}
fn ok(cmd:&str,args:&[&str])->bool{
    Command::new(cmd).args(args).stdout(Stdio::null()).stderr(Stdio::null())
        .status().is_ok_and(|s|s.success())
}
fn route(table:&str)->bool{
    table.lines().any(|line|{
        let fields:Vec<_>=line.split_whitespace().collect();
        fields.get(1)==Some(&"00000000") && fields.get(7)==Some(&"00000000") &&
        fields.get(3).and_then(|s|u32::from_str_radix(s,16).ok()).is_some_and(|flags|flags&1==1)
    })
}
fn dns()->bool{
    ["www.baidu.com","www.bilibili.com"].iter().any(|host|ok("timeout",&["5","nslookup",host,"127.0.0.1"]))
}
fn atomic(path:&str,s:&str)->io::Result<()>{
    let tmp=format!("{}.{}",path,std::process::id());
    fs::write(&tmp,s)?;
    fs::rename(tmp,path)
}
fn sample()->io::Result<()>{
    let mut last=wan();
    let mut at=Instant::now();
    let mut next=at;
    let mut dns_ok=false;
    let mut failures=0u32;
    let mut retry=at;
    loop{
        thread::sleep(Duration::from_secs(5));
        let now=Instant::now();
        let up=route(&read("/proc/net/route"));
        if !up { dns_ok=false; failures=0; next=now; }
        if up && now>=next {
            next=now+Duration::from_secs(30);
            dns_ok=dns();
            let running=ok("pidof",&["dnsmasq"]) && ok("pidof",&["dnscrypt-proxy"]) &&
                ok("pgrep",&["-f","chinadns-ng -C /etc/n5000/chinadns-ng.conf"]) && ok("pidof",&["xray"]) && ok("pidof",&["sing-box"]);
            failures=if dns_ok && running {0} else {failures.saturating_add(1)};
            if failures>=2 && now>=retry {
                retry=now+Duration::from_secs(300);
                // Reuse the tested lock, service order and second DNS checks.
                let _=Command::new("/usr/sbin/n5000-netguard").arg("--recover").spawn()
                    .map(|mut c|thread::spawn(move||{let _=c.wait();}));
            }
        }
        let stamp=Instant::now();
        let dt=stamp.duration_since(at).as_secs_f64();
        let curr=wan();
        let epoch=SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_secs();
        let s=format!(r#"{{"time":{},"wan":{},"dns":{},"rx":{},"tx":{},"memory":{},"temp":{},"drops":{},"bbr":{}}}"#,
            epoch,up,dns_ok,rate(curr.0,last.0,dt),rate(curr.1,last.1,dt),
            available(&read("/proc/meminfo")),number("/sys/class/thermal/thermal_zone0/temp"),
            number("/sys/class/net/eth1/statistics/rx_dropped"),
            read("/proc/sys/net/ipv4/tcp_congestion_control").trim()=="bbr");
        atomic("/tmp/n5000-rust.json",&s)?;
        last=curr; at=stamp;
    }
}
fn valid(id:&str)->bool{!id.is_empty() && id.len()<=64 && id.bytes().all(|b|b.is_ascii_alphanumeric()||b==b'_')}
fn probe(id:&str,port:u16)->u64{
    let output=Command::new("/usr/libexec/n5000-probe").args([id,&port.to_string()]).output();
    output.ok().filter(|o|o.status.success()).and_then(|o|String::from_utf8(o.stdout).ok())
        .and_then(|s|s.trim().parse().ok()).unwrap_or(0)
}
fn ranks(ids:Vec<String>)->io::Result<()>{
    let mut seen=HashSet::new();
    if ids.len()>12 || ids.is_empty() || !ids.iter().all(|s|valid(s)&&seen.insert(s)){
        return Err(io::Error::new(io::ErrorKind::InvalidInput,"invalid pool"));
    }
    // Two probes at a time to limit load on the cellular link.
    for pair in ids.chunks(2){
        thread::scope(|scope|{
            let threads:Vec<_>=pair.iter().enumerate().map(|(i,id)|scope.spawn(move||probe(id,27891+i as u16))).collect();
            for (id,t) in pair.iter().zip(threads){println!("{} {}",id,t.join().unwrap_or(0));}
        });
    }
    Ok(())
}
fn choose(data:&str,current:&str)->Option<(String,u64,u64)>{
    let mut base=None;
    let mut best=(String::new(),0);
    for l in data.lines(){
        let mut row=l.split_whitespace();
        let id=row.next()?;
        let speed=row.next()?.parse::<u64>().ok()?;
        if !valid(id) || row.next().is_some(){return None}
        if id==current {base=Some(speed)}
        if speed>best.1 {best=(id.to_owned(),speed)}
    }
    let b=base?;
    if best.1<100000 || (best.1 as u128)*10 < (b as u128)*13 {return None}
    Some((best.0,b,best.1))
}
fn main()->io::Result<()>{
    let mut args=env::args().skip(1);
    match args.next().as_deref(){
        Some("watch")=>sample(),
        Some("probe")=>ranks(args.collect()),
        Some("choose")=>{
            let current=args.next().unwrap_or_default();
            if let Some((id,base,best))=choose(&io::read_to_string(io::stdin())?,&current){
                println!("{id} {base} {best}");
            }
            Ok(())
        },
        _=>Err(io::Error::new(io::ErrorKind::InvalidInput,"watch | probe | choose"))
    }
}
#[cfg(test)]
mod tests{
    use super::*;
    #[test]fn traffic(){assert_eq!(rate(20,100,5.),0);assert_eq!(rate(122,22,5.),20);}
    #[test]fn routes(){assert!(route("eth1 00000000 010AA8C0 0003 0 0 10 00000000"));assert!(!route("eth0 00000000 00000000 0000 0 0 0 00000000"));}
    #[test]fn memory(){assert_eq!(available("MemAvailable: 12345 kB"),12345);}
    #[test]fn ids(){assert!(!valid("../a"));assert!(!valid("a;ls"));assert!(valid("node_HK12"));}
    #[test]fn threshold(){assert!(choose("a 100000\nb 129999","a").is_none());assert_eq!(choose("a 100000\nb 130000","a").unwrap().0,"b");assert!(choose("b 999999","a").is_none());assert!(choose("a 0\nb 0","a").is_none());}
}
