(function installIceTagEngine(root) {
  const CHASER_CERTS={"4_full":[[9,2,"10000",[]],[10,3,"10200",[0]],[18,1,"2000000",[]],[11,2,"2040000",[2]],[10,3,"2040800",[3]],[17,4,"2050e00",[1,4]],[24,5,"2070e00",[5]],[31,6,"3070e00",[6]],[31,6,"4000000000",[]],[32,7,"4083070e00",[7,8]],[39,8,"4183070e00",[9]],[46,9,"c183070e00",[10]],[36,1,"20000000",[]],[43,2,"1020000000",[12]],[50,3,"81020000000",[13]],[51,2,"10000000000000",[]],[50,3,"18000000000000",[15]],[57,4,"1c081020000000",[14,16]],[66,1,"80000000000000000",[]],[65,2,"c0000000000000000",[18]],[64,3,"e0000000000000000",[19]],[57,4,"f0000000000000000",[20]],[58,5,"f021c081020000000",[17,21]],[59,6,"f061c081020000000",[22]],[60,7,"f0e1c081020000000",[23]],[53,8,"f1e1c081020000000",[24]],[46,9,"f1e3c081020000000",[25]],[45,10,"f1e3c48d1a3070e00",[11,26]],[44,11,"f1e3c68d1a3070e00",[27]],[37,12,"f1e3c78d1a3070e00",[28]],[30,13,"f1e3c78f1a3070e00",[29]],[23,14,"f1e3c78f1e3070e00",[30]],[22,15,"f1e3c78f1e3870e00",[31]],[15,16,"f1e3c78f1e3c70e00",[32]],[8,17,"f1e3c78f1e3c78e00",[33]],[7,18,"f1e3c78f1e3c78f00",[34]]],"5_full":[[10,2,"40000",[]],[11,3,"40400",[0]],[13,1,"200000",[]],[12,2,"202000",[2]],[11,3,"203000",[3]],[19,4,"243c00",[1,4]],[35,2,"1000000000",[]],[43,1,"8000000000000",[]],[35,2,"8080000000000",[7]],[27,3,"8081800000000",[6,8]],[19,4,"8081808000000",[9]],[20,5,"80818082c3c00",[5,10]],[28,6,"80818083c3c00",[11]],[29,7,"80818183c3c00",[12]],[37,8,"80818383c3c00",[13]],[45,9,"80838383c3c00",[14]],[44,10,"82838383c3c00",[15]],[52,11,"83838383c3c00",[16]],[53,12,"183838383c3c00",[17]],[61,13,"383838383c3c00",[18]],[41,1,"200000000",[]],[49,2,"20200000000",[20]],[57,3,"2020200000000",[21]],[65,4,"202020200000000",[22]],[67,2,"100000000000000000",[]],[75,1,"4000000000000000000",[]],[67,2,"c000000000000000000",[25]],[66,3,"c180000000000000000",[24,26]],[65,4,"c1c0000000000000000",[27]],[73,5,"c1e0202020200000000",[23,28]],[81,6,"e1e0202020200000000",[29]],[93,1,"2000000000000000000000",[]],[92,2,"202000000000000000000000",[31]],[91,3,"302000000000000000000000",[32]],[90,4,"382000000000000000000000",[33]],[89,5,"3c2000000000000000000000",[34]],[81,6,"3e2000000000000000000000",[35]],[82,7,"3e220e1e0202020200000000",[30,36]],[83,8,"3e260e1e0202020200000000",[37]],[84,9,"3e2e0e1e0202020200000000",[38]],[76,10,"3e3e0e1e0202020200000000",[39]],[77,11,"3e3e1e1e0202020200000000",[40]],[69,12,"3e3e3e1e0202020200000000",[41]],[61,13,"3e3e3e3e0202020200000000",[42]],[60,14,"3e3e3e3e223a3a3a383c3c00",[19,43]],[59,15,"3e3e3e3e323a3a3a383c3c00",[44]],[58,16,"3e3e3e3e3a3a3a3a383c3c00",[45]],[50,17,"3e3e3e3e3e3a3a3a383c3c00",[46]],[42,18,"3e3e3e3e3e3e3a3a383c3c00",[47]],[34,19,"3e3e3e3e3e3e3e3a383c3c00",[48]],[26,20,"3e3e3e3e3e3e3e3e383c3c00",[49]],[25,21,"3e3e3e3e3e3e3e3e3c3c3c00",[50]],[17,22,"3e3e3e3e3e3e3e3e3e3c3c00",[51]],[9,23,"3e3e3e3e3e3e3e3e3e3e3c00",[52]],[8,24,"3e3e3e3e3e3e3e3e3e3e3e00",[53]]],"6_half":[[19,1,"400",[]],[28,2,"80400",[0]],[37,3,"10080400",[1]],[47,1,"400000000000",[]],[38,2,"c00000000000",[3]],[37,3,"c00000000000",[4]],[38,4,"c02010080400",[2,5]],[39,1,"40000000",[]],[38,2,"8040000000",[7]],[37,3,"c0c040000000",[8,4]],[28,4,"c0e040000000",[9]],[29,5,"c0e050080400",[6,10]],[20,6,"c0e070080400",[11]],[11,7,"c0e070180400",[12]],[12,8,"c0e070180c00",[13]],[41,1,"100000000",[]],[50,2,"20100000000",[15]],[59,1,"400000000000000",[]],[59,1,"1000000000000000",[]],[50,2,"1c00000000000000",[17,18]],[51,3,"1c04020100000000",[16,19]],[42,4,"1c0c020100000000",[20]],[33,5,"1c0c060100000000",[21]],[24,6,"1c0c060300000000",[22]],[23,7,"1c0c060100000000",[23]],[22,8,"1c04000000000000",[24]],[21,9,"400c0e070180400",[14,25]],[11,1,"400",[]],[20,2,"c00",[27]],[19,3,"100c00",[28]],[28,4,"180c00",[29]],[38,2,"8000000000",[]],[37,3,"c0c000000000",[31,4]],[28,4,"c0e000000000",[32]],[29,5,"c0e010180c00",[30,33]],[30,6,"c0e030180c00",[34]],[21,7,"c0e070180c00",[35]],[12,8,"c0e070380c00",[36]],[13,9,"c0e070381c00",[37]],[24,2,"8000",[]],[33,3,"1008000",[39]],[42,4,"201008000",[40]],[51,3,"1c04000000000000",[19]],[42,4,"1c0c000000000000",[42]],[41,5,"1c0c040201008000",[41,43]],[32,6,"1c0c060201008000",[44]],[23,7,"1c0c060301008000",[45]],[14,8,"1c0c060301808000",[46]],[13,9,"1c0c06030180c000",[47]],[22,10,"1c0cc6e371b8fc00",[26,38,48]],[31,11,"1c0cc6e371f8fc00",[49]],[40,12,"1c0cc6e3f1f8fc00",[50]],[49,13,"1c0cc7e3f1f8fc00",[51]],[48,14,"1c0ec7e3f1f8fc00",[52]],[57,15,"1c0fc7e3f1f8fc00",[53]],[56,16,"1e0fc7e3f1f8fc00",[54]],[55,17,"1f0fc7e3f1f8fc00",[55]],[64,18,"1f8fc7e3f1f8fc00",[56]]],"7_P":[[23,8,"2000",[]],[23,2,"2000",[]],[33,3,"802000",[1]],[43,4,"200802000",[2]],[53,5,"80200802000",[3]],[74,2,"10000000000000000",[]],[84,1,"800000000000000000000",[]],[74,2,"1800000000000000000000",[6]],[73,3,"1804010000000000000000",[5,7]],[63,4,"1806010000000000000000",[8]],[53,5,"1806018000000000000000",[9]],[54,6,"1806018020080200802000",[4,10]],[44,7,"1806018060080200802000",[11]],[34,8,"1806018060180200802000",[12]],[24,9,"1806018060180600802000",[0,13]],[14,10,"1806018060180601802000",[14]],[15,11,"1806018060180601806000",[15]],[27,2,"20000",[]],[37,3,"8020000",[17]],[47,4,"2008020000",[18]],[57,5,"802008020000",[19]],[77,1,"10000000000000000000",[]],[67,2,"30000000000000000000",[21]],[66,3,"30080000000000000000",[22]],[56,4,"300c0000000000000000",[23]],[57,5,"300c0000000000000000",[24]],[56,6,"300c0200802008020000",[20,25]],[46,7,"300c0300802008020000",[26]],[36,8,"300c0300c02008020000",[27]],[26,9,"300c0300c03008020000",[28]],[16,10,"300c0300c0300c020000",[29]],[15,11,"300c0300c0300c030000",[30]],[25,12,"18360d8360d8360d83e000",[16,31]],[35,13,"18360d8360d8360f83e000",[32]],[45,14,"18360d8360d83e0f83e000",[33]],[55,15,"18360d8360f83e0f83e000",[34]],[65,16,"18360d83e0f83e0f83e000",[35]],[75,17,"18360f83e0f83e0f83e000",[36]],[85,18,"183e0f83e0f83e0f83e000",[37]],[86,19,"383e0f83e0f83e0f83e000",[38]],[87,20,"783e0f83e0f83e0f83e000",[39]],[97,21,"f83e0f83e0f83e0f83e000",[40]]],"7_Q":[[31,1,"200000",[]],[41,2,"80200000",[0]],[51,3,"20080200000",[1]],[61,4,"8020080200000",[2]],[71,5,"2008020080200000",[3]],[81,6,"802008020080200000",[4]],[91,7,"200802008020080200000",[5]],[101,8,"80200802008020080200000",[6]],[105,4,"400000000000000000000000000",[]],[122,1,"10000000000000000000000000000",[]],[123,2,"4010000000000000000000000000000",[9]],[123,2,"10000000000000000000000000000000",[]],[113,3,"1c010000000000000000000000000000",[10,11]],[114,4,"1c030000000000000000000000000000",[12]],[105,2,"400000000000000000000000000",[]],[115,3,"600000000000000000000000000",[14]],[114,4,"80600000000000000000000000000",[15]],[104,5,"1c0f0600000000000000000000000000",[8,13,16]],[103,6,"1c0f0700000000000000000000000000",[17]],[102,7,"1c0f0780000000000000000000000000",[18]],[101,8,"1c0f07c0000000000000000000000000",[19]],[111,9,"1c0f07e0080200802008020080200000",[7,20]],[121,10,"1c0f87e0080200802008020080200000",[21]],[131,11,"1e0f87e0080200802008020080200000",[22]],[137,3,"80000000000000000000000000000000",[]],[137,3,"10000000000000000000000000000000000",[]],[147,4,"30080000000000000000000000000000000",[24,25]],[137,1,"80000000000000000000000000000000",[]],[137,1,"10000000000000000000000000000000000",[]],[147,2,"30080000000000000000000000000000000",[27,28]],[157,3,"8030080000000000000000000000000000000",[29]],[156,4,"2008030080000000000000000000000000000000",[30]],[146,5,"8030080000000000000000000000000000000",[26,31]],[152,2,"80000000000000000000000000000000000000",[]],[153,3,"180000000000000000000000000000000000000",[33]],[154,4,"380000000000000000000000000000000000000",[34]],[155,5,"780000000000000000000000000000000000000",[35]],[147,2,"2000000000000000000000000000000000000000",[]],[146,3,"2008030080000000000000000000000000000000",[29,37]],[156,4,"200c030080000000000000000000000000000000",[38]],[155,5,"300c030080000000000000000000000000000000",[39]],[145,6,"3f8c030080000000000000000000000000000000",[32,36,40]],[144,7,"3f8e030080000000000000000000000000000000",[41]],[143,8,"3f8f030080000000000000000000000000000000",[42]],[142,9,"3f8f830080000000000000000000000000000000",[43]],[141,10,"3f8fc30080000000000000000000000000000000",[44]],[131,11,"3f8fe30080000000000000000000000000000000",[45]],[132,12,"3f8fe3089e0f87e0080200802008020080200000",[23,46]],[133,13,"3f8fe3189e0f87e0080200802008020080200000",[47]],[134,14,"3f8fe3389e0f87e0080200802008020080200000",[48]],[135,15,"3f8fe3789e0f87e0080200802008020080200000",[49]],[125,16,"3f8fe3f89e0f87e0080200802008020080200000",[50]],[126,17,"3f8fe3f8be0f87e0080200802008020080200000",[51]],[116,18,"3f8fe3f8fe0f87e0080200802008020080200000",[52]],[117,19,"3f8fe3f8fe1f87e0080200802008020080200000",[53]],[107,20,"3f8fe3f8fe3f87e0080200802008020080200000",[54]],[97,21,"3f8fe3f8fe3f8fe0080200802008020080200000",[55]]],"8_P":[[25,2,"4000",[]],[36,3,"2004000",[0]],[47,4,"1002004000",[1]],[58,5,"801002004000",[2]],[69,6,"400801002004000",[3]],[102,1,"80000000000000000000000",[]],[103,2,"40080000000000000000000000",[5]],[103,2,"100000000000000000000000000",[]],[92,3,"1c0080000000000000000000000",[6,7]],[81,4,"1c0180000000000000000000000",[8]],[80,5,"1c0180200000000000000000000",[9]],[69,6,"1c0180300000000000000000000",[10]],[70,7,"1c0180300200400801002004000",[4,11]],[59,8,"1c0180300600400801002004000",[12]],[48,9,"1c0180300600c00801002004000",[13]],[37,10,"1c0180300600c01801002004000",[14]],[26,11,"1c0180300600c01803002004000",[15]],[15,12,"1c0180300600c01803006004000",[16]],[16,13,"1c0180300600c0180300600c000",[17]],[18,1,"80000",[]],[29,2,"c0000",[19]],[40,1,"8000000000000",[]],[29,2,"8010000000000",[21]],[30,3,"80100200c0000",[20,22]],[41,4,"80100600c0000",[23]],[52,5,"80300600c0000",[24]],[63,6,"180300600c0000",[25]],[83,2,"1000000000000000000",[]],[84,3,"801000000000000000000",[27]],[85,2,"4000000000000000000",[]],[96,1,"800000000000000000000000",[]],[85,2,"1800000000000000000000000",[30]],[84,3,"1802004000000000000000000",[29,31]],[73,4,"1803805000000000000000000",[28,32]],[62,5,"1803807000000000000000000",[33]],[63,6,"1803807000000000000000000",[34]],[62,7,"18038070080180300600c0000",[26,35]],[61,8,"180380700c0180300600c0000",[36]],[50,9,"180380700e0180300600c0000",[37]],[39,10,"180380700e01c0300600c0000",[38]],[28,11,"180380700e01c0380600c0000",[39]],[17,12,"180380700e01c0380700c0000",[40]],[16,13,"180380700e01c0380700e0000",[41]],[27,14,"1c1983b0760ec1d83b0760fc000",[18,42]],[38,15,"1c1983b0760ec1d83b07e0fc000",[43]],[49,16,"1c1983b0760ec1d83f07e0fc000",[44]],[60,17,"1c1983b0760ec1f83f07e0fc000",[45]],[71,18,"1c1983b0760fc1f83f07e0fc000",[46]],[82,19,"1c1983b07e0fc1f83f07e0fc000",[47]],[93,20,"1c1983f07e0fc1f83f07e0fc000",[48]],[94,21,"1c1b83f07e0fc1f83f07e0fc000",[49]],[105,22,"1c1f83f07e0fc1f83f07e0fc000",[50]],[106,23,"3c1f83f07e0fc1f83f07e0fc000",[51]],[107,24,"7c1f83f07e0fc1f83f07e0fc000",[52]],[118,25,"fc1f83f07e0fc1f83f07e0fc000",[53]]],"8_Q":[[34,1,"800000",[]],[45,2,"400800000",[0]],[56,3,"200400800000",[1]],[67,4,"100200400800000",[2]],[78,5,"80100200400800000",[3]],[89,6,"40080100200400800000",[4]],[100,7,"20040080100200400800000",[5]],[111,8,"10020040080100200400800000",[6]],[122,9,"8010020040080100200400800000",[7]],[126,3,"20000000000000000000000000000000",[]],[127,2,"100000000000000000000000000000000",[]],[127,2,"40000000000000000000000000000000000",[]],[126,3,"40180000000000000000000000000000000",[10,11]],[137,4,"401e0000000000000000000000000000000",[9,12]],[147,2,"4000000000000000000000000000000000000",[]],[147,2,"10000000000000000000000000000000000000",[]],[136,3,"1c000000000000000000000000000000000000",[14,15]],[137,4,"1c000000000000000000000000000000000000",[16]],[136,5,"1c0601e0000000000000000000000000000000",[13,17]],[135,6,"1c0701e0000000000000000000000000000000",[18]],[135,6,"4000000000000000000000000000000000",[]],[124,7,"1c07c1e0000000000000000000000000000000",[19,20]],[123,8,"1c07c1f0000000000000000000000000000000",[21]],[122,9,"1c07c1f8000000000000000000000000000000",[22]],[133,10,"1c07c1fc008010020040080100200400800000",[8,23]],[144,11,"1c07e1fc008010020040080100200400800000",[24]],[145,12,"1c07e1fc008010020040080100200400800000",[25]],[144,13,"1e07e1fc008010020040080100200400800000",[26]],[155,14,"1f07e1fc008010020040080100200400800000",[27]],[162,1,"80000000000000000000000000000000000000",[]],[162,1,"20000000000000000000000000000000000000000",[]],[173,2,"60080000000000000000000000000000000000000",[29,30]],[172,3,"60080000000000000000000000000000000000000",[31]],[173,4,"10060080000000000000000000000000000000000000",[32]],[184,5,"30060080000000000000000000000000000000000000",[33]],[184,1,"8000000000000000000000000000000000000000000000000",[]],[173,2,"8010000000000000000000000000000000000000000000000",[35]],[172,3,"8010020060080000000000000000000000000000000000000",[31,36]],[183,4,"8010030060080000000000000000000000000000000000000",[37]],[194,5,"8010030060080000000000000000000000000000000000000",[38]],[183,6,"10030060080000000000000000000000000000000000000",[34,39]],[194,5,"8018030060080000000000000000000000000000000000000",[38]],[193,6,"c018030060080000000000000000000000000000000000000",[41]],[182,7,"8018030060080000000000000000000000000000000000000",[40,42]],[171,8,"20060080000000000000000000000000000000000000",[43]],[172,3,"8000000000000000000000000000000000000000000",[]],[173,4,"18060080000000000000000000000000000000000000",[32,45]],[184,5,"38060080000000000000000000000000000000000000",[46]],[183,4,"8010038060080000000000000000000000000000000000000",[37,45]],[194,5,"8010038060080000000000000000000000000000000000000",[48]],[183,6,"10038060080000000000000000000000000000000000000",[47,49]],[194,5,"8018038060080000000000000000000000000000000000000",[48]],[193,6,"c018038060080000000000000000000000000000000000000",[51]],[182,7,"8018038060080000000000000000000000000000000000000",[50,52]],[188,1,"200000000000000000000000000000000000000000000",[]],[189,2,"100200000000000000000000000000000000000000000000",[54]],[189,2,"400000000000000000000000000000000000000000000000",[]],[178,3,"700200000000000000000000000000000000000000000000",[55,56]],[179,4,"700600000000000000000000000000000000000000000000",[57]],[180,5,"700e00000000000000000000000000000000000000000000",[58]],[191,6,"701e00000000000000000000000000000000000000000000",[59]],[192,7,"f01e00000000000000000000000000000000000000000000",[60]],[171,2,"4000000000000000000000000000000000000000000000",[]],[172,3,"4008000000000000000000000000000000000000000000",[62]],[183,4,"8014038060080000000000000000000000000000000000000",[37,63]],[194,5,"801c038060080000000000000000000000000000000000000",[64]],[193,6,"c01c038060080000000000000000000000000000000000000",[65]],[192,7,"e01c038060080000000000000000000000000000000000000",[66]],[181,8,"ff1de38060080000000000000000000000000000000000000",[53,61,67]],[170,9,"ff1fe38060080000000000000000000000000000000000000",[44,68]],[169,10,"ff1fe3c060080000000000000000000000000000000000000",[69]],[168,11,"ff1fe3e060080000000000000000000000000000000000000",[70]],[167,12,"ff1fe3f060080000000000000000000000000000000000000",[71]],[166,13,"ff1fe3f860080000000000000000000000000000000000000",[72]],[155,14,"ff1fe3fc60080000000000000000000000000000000000000",[73]],[156,15,"ff1fe3fc6089f07e1fc008010020040080100200400800000",[28,74]],[157,16,"ff1fe3fc6189f07e1fc008010020040080100200400800000",[75]],[158,17,"ff1fe3fc6389f07e1fc008010020040080100200400800000",[76]],[159,18,"ff1fe3fc6789f07e1fc008010020040080100200400800000",[77]],[160,19,"ff1fe3fc6f89f07e1fc008010020040080100200400800000",[78]],[149,20,"ff1fe3fc7f89f07e1fc008010020040080100200400800000",[79]],[150,21,"ff1fe3fc7f8bf07e1fc008010020040080100200400800000",[80]],[139,22,"ff1fe3fc7f8ff07e1fc008010020040080100200400800000",[81]],[140,23,"ff1fe3fc7f8ff0fe1fc008010020040080100200400800000",[82]],[129,24,"ff1fe3fc7f8ff1fe1fc008010020040080100200400800000",[83]],[118,25,"ff1fe3fc7f8ff1fe3fc008010020040080100200400800000",[84]]],"1_full":[[9,1,"2020",[]],[8,2,"2220",[0]],[4,3,"2220",[1]]],"2_full":[[26,1,"200000",[]],[27,2,"4200000",[0]],[22,3,"c200000",[1]],[6,1,"80",[]],[11,2,"c0",[3]],[12,3,"8c0",[4]],[17,4,"c6018c0",[2,5]],[16,5,"c6218c0",[6]],[15,6,"c6318c0",[7]],[10,7,"c6318c0",[8]],[5,8,"c6318c0",[9]]],"3_full":[[39,1,"200200000000",[]],[37,1,"80080000000",[]],[38,2,"28a280000000",[0,1]],[44,3,"28a280000000",[2]],[38,4,"38a280000000",[3]],[32,5,"38e280000000",[4]],[15,1,"200200",[]],[13,1,"80080",[]],[14,2,"28a280",[6,7]],[8,3,"28a280",[8]],[14,4,"28a380",[9]],[20,5,"28e380",[10]],[26,6,"38e38038e380",[5,11]],[27,7,"38e38038e380",[12]],[26,8,"38e38838e380",[13]],[25,9,"38e38c38e380",[14]],[24,10,"38e38e38e380",[15]],[18,11,"38e38e38e380",[16]],[12,12,"38e38e38e380",[17]],[6,13,"38e38e38e380",[18]]]};
  const PROOF_CAPTURE={3:6,5:14,7:22,9:30,11:39,13:48,15:57,17:66};
  function proofChaserStep(n,a,b,destroyed,progress,complete=0) {
    const m=(n-1)/2, H=n-1,center=m*n+m;
    if(!PROOF_CAPTURE[n])return null;
    const point=(r,c)=>r*n+c;
    const rc=p=>[Math.floor(p/n),p%n];
    const manhattan=(a,b)=>{const [r,c]=rc(a),[u,v]=rc(b);return Math.abs(r-u)+Math.abs(c-v);};
    const world=(f,x,y)=>[f.r+f.xr*x+f.yr*y,f.c+f.xc*x+f.yc*y];
    const projected=(f,x,y)=>{let [r,c]=world(f,x,y);return point(Math.max(0,Math.min(H,r)),Math.max(0,Math.min(H,c)));};
    const local=(f,p)=>{const [r,c]=rc(p);return [(r-f.r)*f.xr+(c-f.c)*f.xc,(r-f.r)*f.yr+(c-f.c)*f.yc];};
    const reframe=(f,x,y,sx,sy)=>{const [r,c]=world(f,x,y);return{r,c,xr:f.xr*sx,xc:f.xc*sx,yr:f.yr*sy,yc:f.yc*sy};};
    const stride=m+3;
    const xy=i=>[i%stride-1,Math.floor(i/stride)-1];
    const id=(x,y)=>(y+1)*stride+x+1;
    let p=progress;
    if(!p){
      if(b!==center||BigInt(destroyed)!==0n||complete!==0)return null;
      const route=[];
      for(let r=m-1;r>=0;r--)route.push(point(r,m));
      for(let r=1;r<n;r++)route.push(point(r,m));
      p={stage:'middle',route,expected:b};
    }
    if(p.expected!==b)return null;
    function emit(c,next,kind){
      if(c===undefined||manhattan(b,c)>1)return null;
      if(next)next.expected=c;
      return {path:[c],proof:next,certified:true,kind,bound:PROOF_CAPTURE[n]-complete,depth:Math.max(0,PROOF_CAPTURE[n]-complete-1),nodes:0,ms:0};
    }
    function walk(route,stage,frame){
      return {stage,route,frame,expected:b};
    }
    function cert(key,frame){const rows=CHASER_CERTS[key];return rows?{stage:'cert',key,i:rows.length-1,frame,expected:b}:null;}
    for(let k=0;k<4;k++){
      if(p.stage==='middle'){
        if(p.route.length)return emit(p.route[0],{...p,route:p.route.slice(1)},'Certified middle-column cut');
        const [,col]=rc(a);if(col===m)return null;
        const s=col>m?1:-1;
        const f={r:H,c:m+s,xr:0,xc:s,yr:-1,yc:0};
        if(m<=5)p=cert(m+'_full',f);
        else if(m===6){
          const route=[];for(let y=1;y<=m;y++)route.push(projected(f,-1,y));
          for(let x=0;x<m;x++)route.push(projected(f,x,m));
          p=walk(route,'half',f);
        }else{
          const route=[projected(f,0,0),projected(f,1,0)];
          for(let y=1;y<=m+1;y++)route.push(projected(f,1,y));
          for(let x=2;x<m;x++)route.push(projected(f,x,m+1));
          p=walk(route,'elbow',f);
        }
        if(!p)return null;
      }else if(p.stage==='half'||p.stage==='elbow'){
        if(p.route.length)return emit(p.route[0],{...p,route:p.route.slice(1)},p.stage==='half'?'Certified transverse cut':'Certified elbow cut');
        const [x,y]=local(p.frame,a);
        if(p.stage==='half'){
          if(y===m)return null;
          const f=reframe(p.frame,m-1,y<m?0:H,-1,y<m?1:-1);
          p=cert(m+'_half',f);
        }else{
          p=cert(m+'_'+(x>=2&&y<=m?'P':'Q'),p.frame);
        }
        if(!p)return null;
      }else if(p.stage==='cert'){
        const rows=CHASER_CERTS[p.key],row=rows?.[p.i];if(!row)return null;
        const [vr,vc]=xy(row[0]);
        if(projected(p.frame,vr,vc)!==b)return null;
        const [x,y]=local(p.frame,a);
        if(x<0||x>=m||y<0||y>H)return null;
        const A=1n<<BigInt(id(x,y));
        for(const ref of row[3]){
          const child=rows[ref];
          if((BigInt('0x'+child[2])&A)===0n)continue;
          const [cx,cy]=xy(child[0]),c=projected(p.frame,cx,cy);
          return emit(c,{...p,i:ref},'Certified endgame');
        }
        // A remaining endpoint adjacent to the virtual Amber is also adjacent
        // to the projected real Amber, which the direct capture check handles.
        return null;
      }else return null;
    }
    return null;
  }
  // A virtual certificate step can project to the same real tile.
  // Compress that pass and the hypothetical runner wait into this decision:
  // neither changes the available ice or either piece's position. Continue
  // the certificate from the same runner endpoint until it really moves.
  // Track the skipped rounds so the displayed/tactical bound stays valid.
  function proofChaser(n,a,b,destroyed,progress,complete=0) {
    let skipped=progress?.skippedPasses??0;
    while(complete+skipped<PROOF_CAPTURE[n]){
      const result=proofChaserStep(n,a,b,destroyed,progress,complete+skipped);
      if(!result)return null;
      if(result.path[0]!==b){
        if(result.proof&&skipped)result.proof.skippedPasses=skipped;
        return result;
      }
      if(!result.proof)return null;
      progress=result.proof;
      destroyed=BigInt(destroyed)|(1n<<BigInt(b));
      skipped++;
    }
    return null;
  }
  /* Ice Tag AI. Pure, deterministic engine; no dependencies. */
  function createEngine(n) {
    const N=n*n, bits=Array.from({length:N},(_,i)=>1n<<BigInt(i)), ALL=(1n<<BigInt(N))-1n;
    const rows=Array.from({length:n},(_,r)=>((1n<<BigInt(n))-1n)<<BigInt(r*n));
    const cols=Array.from({length:n},(_,c)=>bits.reduce((s,b,i)=>i%n===c?s|b:s,0n));
    const LEFT=cols[0],RIGHT=cols[n-1], SHIFT=BigInt(n);
    const R=Array.from({length:N},(_,i)=>Math.floor(i/n)), C=Array.from({length:N},(_,i)=>i%n);
    const adj=Array.from({length:N},(_,i)=>[R[i]>0?i-n:-1,C[i]>0?i-1:-1,C[i]<n-1?i+1:-1,R[i]<n-1?i+n:-1].filter(x=>x>=0));
    const near=adj.map((a,i)=>a.reduce((m,c)=>m|bits[c],bits[i]));
    const idx=new Map(bits.map((b,i)=>[b,i]));
    const dist=(a,b)=>Math.abs(R[a]-R[b])+Math.abs(C[a]-C[b]);
    const ball=Array.from({length:N},(_,b)=>{
      const arr=Array(2*n+1).fill(0n);
      for(let i=0;i<N;i++)arr[dist(i,b)]|=bits[i];
      for(let d=1;d<arr.length;d++)arr[d]|=arr[d-1];
      return arr;
    });
    const closed=m=>(m|((m&~LEFT)>>1n)|((m&~RIGHT)<<1n)|(m>>SHIFT)|(m<<SHIFT))&ALL;
    const count=m=>{let k=0;while(m){m&=m-1n;k++;}return k;};
    const list=m=>{const a=[];while(m){const z=m&-m;a.push(idx.get(z));m^=z;}return a;};
    const reach=(m,L)=>closed(closed(m)&L)&L;
    const component=(start,L)=>{let m=start&L,old;do{old=m;m=closed(m)&L;}while(m!==old);return m;};
    const allComponents=L=>{const a=[];while(L){const m=component(L&-L,L);a.push(m);L^=m;}return a;};
    const bounds=m=>{let minr=n,maxr=-1,minc=n,maxc=-1;for(let r=0;r<n;r++)if(m&rows[r]){minr=Math.min(minr,r);maxr=r;}for(let c=0;c<n;c++)if(m&cols[c]){minc=Math.min(minc,c);maxc=c;}return {minr,maxr,minc,maxc,w:maxc-minc+1,h:maxr-minr+1};};
    const rect=Array.from({length:n+1},()=>Array(n+1).fill(0));
    for(let s=2;s<=2*n;s++)for(let w=1;w<=n;w++){
      const h=s-w;if(h<1||h>n)continue;let best=Infinity;
      for(let i=1;i<=w;i++)best=Math.min(best,i+h-1+Math.max(rect[i-1][h-1],rect[w-i][h]));
      for(let i=1;i<=h;i++)best=Math.min(best,i+w-1+Math.max(rect[w-1][i-1],rect[w][h-i]));
      rect[w][h]=best;
    }
    const dp=new Map();let nodes=0,deadline=Infinity;
    const TIMEOUT={};
    function check(){if((++nodes&127)===0&&performance.now()>=deadline)throw TIMEOUT;}
    // A fixed escape route is a lower bound on adaptive play. At round k,
    // Amber can only have removed tiles at distance <= k. Work backwards
    // from places he cannot possibly visit by round j.
    function escape(L,b,j){
      if(j>=2*n)return 0n;
      let m=L&~ball[b][j];
      if(!m)return 0n;
      for(let k=j-1;k>0;k--)m=reach(m,L&~ball[b][k]);
      return m;
    }

    // Number just the reachable ice so that even an irregular island on a
    // large grid can fit in two 32-bit words. A byte lookup gives the union
    // of the one-step neighborhoods of up to eight starting tiles.
    function pack(region){
      const tiles=list(region);
      function word(offset){
        const bit=new Int32Array(N),part=tiles.slice(offset,offset+32);
        part.forEach((p,i)=>bit[p]=1<<i);
        const local=adj.map((moves,b)=>moves.reduce((m,c)=>m|bit[c],bit[b]));
        const expand=new Int32Array(2048);
        for(let i=0;i<tiles.length;i++){
          const base=(i>>>3)*256, limit=1<<(i&7);
          for(let k=0;k<limit;k++)expand[base+limit+k]=expand[base+k]|local[tiles[i]];
        }
        const towards=adj.map((moves,b)=>moves.map(c=>{
          let m=0;
          for(const p of part)if(dist(c,p)<dist(b,p))m|=bit[p];
          return m;
        }));
        const danger=adj.map((_,b)=>{
          const d=new Int32Array(2*n+1);
          for(const p of part)d[dist(p,b)]|=bit[p];
          for(let k=1;k<d.length;k++)d[k]|=d[k-1];
          return d;
        });
        return {bit,local,expand,towards,danger};
      }
      const lo=word(0),hi=word(32);
      function step(t,x,y){
        return t[x&255]|t[256+((x>>>8)&255)]|t[512+((x>>>16)&255)]|t[768+(x>>>24)]|
          t[1024+(y&255)]|t[1280+((y>>>8)&255)]|t[1536+((y>>>16)&255)]|t[1792+(y>>>24)];
      }
      // Packed equivalent of reach(escape(L,b,j),L) === L, including
      // the initial two steps before Amber moves (k = 0).
      function allEscape(x,y,b,j){
        if(j>=2*n)return false;
        const dx=lo.danger[b],dy=hi.danger[b];
        let f=x&~dx[j],g=y&~dy[j];
        if(!(f|g))return false;
        for(let k=j-1;k>=0;k--){
          const lx=x&~dx[k],ly=y&~dy[k];
          const a=step(lo.expand,f,g)&lx,d=step(hi.expand,f,g)&ly;
          f=step(lo.expand,a,d)&lx;
          g=step(hi.expand,a,d)&ly;
        }
        return x===f&&y===g;
      }
      // Direct-mapped transposition table. Verify both words, Amber's square
      // and the horizon on every hit. Collisions only evict cached work.
      const size=tiles.length<=16?1<<14:1<<18;
      const keyX=new Int32Array(size),keyY=new Int32Array(size),pos=new Int32Array(size);
      const valX=new Int32Array(size),valY=new Int32Array(size);
      // Return the second word separately to avoid allocating in the hot loop.
      let upper=0;
      function search(x,y,b,j){
        check();
        let u=x&~lo.local[b],v=y&~hi.local[b];
        if(!(u|v)){upper=0;return 0;}
        if(j===1&&x===u&&y===v){upper=y;return x;}
        let slot=0,tag=0;
        if(j>1){
          tag=b*256+j;
          const hash=Math.imul(x,0x9e3779b1)^Math.imul(y,0xc2b2ae35)^Math.imul(tag,0x85ebca6b);
          slot=(hash^(hash>>>16))&(size-1);
          if(keyX[slot]===x&&keyY[slot]===y&&pos[slot]===tag){
            upper=valY[slot];return valX[slot];
          }
          if(allEscape(x,y,b,j)){upper=y;return x;}
          const moves=adj[b],towardLo=lo.towards[b],towardHi=hi.towards[b];
          for(let i=0;i<moves.length;i++){
            // Project a step away from every live tile onto the half-plane
            // containing the ice, then compress any passes (runner waits).
            if(!((x&towardLo[i])|(y&towardHi[i])))continue;
            const c=moves[i];
            u&=search(x&~lo.bit[c],y&~hi.bit[c],c,j-1);
            v&=upper;
            if(!(u|v))break;
          }
        }
        const a=step(lo.expand,u,v)&x,d=step(hi.expand,u,v)&y;
        const out=step(lo.expand,a,d)&x;
        upper=step(hi.expand,a,d)&y;
        if(j>1){
          keyX[slot]=x;keyY[slot]=y;pos[slot]=tag;
          valX[slot]=out;valY[slot]=upper;
        }
        return out;
      }
      function solveMask(L,b,j){
        if(!j)return L;
        let x=0,y=0;
        for(const p of tiles)if(bits[p]&L){x|=lo.bit[p];y|=hi.bit[p];}
        x=search(x,y,b,j);y=upper;
        let out=0n;
        while(x){out|=bits[tiles[31-Math.clz32(x&-x)]];x&=x-1;}
        while(y){out|=bits[tiles[63-Math.clz32(y&-y)]];y&=y-1;}
        return out;
      }
      return {region,solveMask};
    }
    let packed=null;
    function prepare(L){
      // The numbering and transpositions stay valid as this island shrinks.
      if(packed&&!(L&~packed.region))return;
      if(count(L)<=64)packed=pack(L);
    }
    // W is the set of starting tiles from which Rockhopper can survive j
    // rounds. L excludes Amber and the melted trail. Amber must move. The
    // old pass-allowed variant had the same values: a runner could wait out
    // every pass at a safe endpoint without changing the abstract board.
    function W(L,b,j){
      if(packed&&!(L&~packed.region))return packed.solveMask(L,b,j);
      check();
      if(!L||j===0||j<=2*n&&!(L&ball[b][j]))return L;
      if(j===1)return reach(L&~near[b],L);
      const key=(L<<18n)|BigInt(b*256+j);
      const saved=dp.get(key);
      if(saved!==undefined)return saved;
      if(reach(escape(L,b,j),L)===L)return L;
      let q=L&~near[b];
      for(const c of adj[b]){
        q&=W(L&~bits[c],c,j-1);
        if(!q)break;
      }
      const out=reach(q,L);
      if(dp.size<100000)dp.set(key,out);
      return out;
    }
    // Return all final endpoints that guarantee at least j complete rounds.
    function Q(L,b,j,candidates=ALL) {
      let q=L&~near[b]&candidates;
      if(j<=1||!(q&~escape(L,b,j)))return q;
      for(const c of adj[b]){
        q &= W(L&~bits[c],c,j-1);
        if(!q)break;
      }
      return q;
    }
    function pathsForRunner(a,b,L,steps=2){
      const map=new Map();
      function add(p,path){if(p!==b && !map.has(p))map.set(p,path);}
      if(L&bits[a])add(a,[]);
      for(const p of adj[a])if(L&bits[p]){
        add(p,[p]);
        if(steps>=2)for(const q of adj[p])if(L&bits[q])add(q,[p,q]);
      }
      return map;
    }
    // Estimate remaining rounds after a planned cut. Bounding rectangle recurrence
    // is adjusted for the actual component (area + distance and asymmetry).
    const tailCache=new Map();
    function tail(Cm,b) {
      if(!Cm)return 0;
      const key=(Cm<<9n)|BigInt(b);
      if(tailCache.has(key))return tailCache.get(key);
      const {minr,maxr,minc,maxc,w,h}=bounds(Cm);
      let dmin=0,dmax=2*n;
      while(dmin<2*n&&!(Cm&ball[b][dmin]))dmin++;
      while(dmax>0&&!(Cm&~ball[b][dmax-1]))dmax--;
      const area=count(Cm);
      const dc=Math.min(...[minr,maxr].flatMap(r=>[minc,maxc].map(c=>Math.abs(r-R[b])+Math.abs(c-C[b]))));
      // A solid bounding rectangle is pessimistic for sparse or thin components.
      const density=area/(w*h);
      const rectangle=dc+rect[w][h]-1;
      const thin=dmin+area*0.91+0.18*Math.min(w,h)-0.8;
      let value=Math.max(dmax-0.65,Math.min(rectangle-0.50*(1-density)*rect[w][h],thin));
      if(area===1)value=dmin;
      if(tailCache.size<50000)tailCache.set(key,value);
      return value;
    }
    function route(path,target,verticalFirst) {
      let at=path.at(-1);
      const moveR=()=>{while(R[at]!==R[target]){at+=(R[target]>R[at]?n:-n);path.push(at);}};
      const moveC=()=>{while(C[at]!==C[target]){at+=(C[target]>C[at]?1:-1);path.push(at);}};
      if(verticalFirst){moveR();moveC();}else{moveC();moveR();}
      return path;
    }
    function makePlans(b,L,starts,previous=[]){
      const plans=[],seen=new Set(), bb=bounds(L);
      function add(p,kind){
        if(!p.length||p[0]===b||p.length>5*n+5)return;
        const key=p.join(',');
        if(!seen.has(key)){seen.add(key);plans.push({p,kind});}
      }
      if(previous.length&&adj[b].includes(previous[0])&&previous.every((c,i)=>i===0||adj[previous[i-1]].includes(c)))add(previous,'continue');
      for(const c of adj[b])add([c],'step');
      for(const a of starts)for(let o=0;o<2;o++)add(route([b],a,!!o).slice(1),'pursuit');
      if(!L)return plans;
      // The relevant ice need not still be rectangular. Sweep both whole
      // lines and individual contiguous runs along an already broken boundary.
      function linePlans(vertical,fixed,lo,hi){
        const tile=t=>vertical?t*n+fixed:fixed*n+t;
        const runs=[];let begin=-1;
        for(let t=lo;t<=hi+1;t++){
          const live=t<=hi&&Boolean(L&bits[tile(t)]);
          if(live&&begin<0)begin=t;
          if(!live&&begin>=0){runs.push([begin,t-1]);begin=-1;}
        }
        if(!runs.length)return;
        const spans=[[runs[0][0],runs.at(-1)[1]],...runs];
        for(const [u,v] of spans)for(let rev=0;rev<2;rev++){
          const p=tile(rev?v:u),q=tile(rev?u:v);
          for(let o=0;o<2;o++)add(route(route([b],p,!!o),q,vertical).slice(1),vertical?'column cut':'row cut');
          // If Amber already sits on this line, a shorter pass can connect
          // the old destruction trail directly to an outer boundary.
          const same=vertical?C[b]===fixed:R[b]===fixed;
          const bAxis=vertical?R[b]:C[b];
          if(same&&bAxis>=u-1&&bAxis<=v+1)add(route([b],q,vertical).slice(1),'partial cut');
        }
      }
      for(let c=bb.minc;c<=bb.maxc;c++)linePlans(true,c,bb.minr,bb.maxr);
      for(let r=bb.minr;r<=bb.maxr;r++)linePlans(false,r,bb.minc,bb.maxc);
      return plans;
    }
    // Evaluate a fixed Amber walk against EVERY possible Rockhopper endpoint in parallel:
    // propagate each final component backwards through the changing live masks.
    // At each Amber landing the endpoint must not coincide with him. It MAY
    // be adjacent: unlike W, we are testing a fixed path rather than arbitrary replies.
    function planValues(path,L,b,starts){
      let curr=L;
      const masks=[L];
      for(const c of path){curr&=~bits[c];masks.push(curr);}
      const values=new Float64Array(starts.length);
      // Default: maximum capture time along this path if no endpoint survives.
      values.fill(path.length);
      const comps=allComponents(curr), last=path.at(-1);
      for(const Cm of comps){
        let m=Cm;
        for(let k=path.length-1;k>=0&&m;k--){
          if(k===0)break;
          m=reach(m,masks[k]); // undo Rockhopper's move before Amber's (k+1)-th move
        }
        if(!m)continue;
        // Undo first Amber landing (already filtered by subsequent reach in masks[1]).
        m &= masks[1];
        const value=path.length+tail(Cm,last);
        for(let i=0;i<starts.length;i++)if(m&bits[starts[i]])values[i]=Math.max(values[i],value);
      }
      // If a runner cannot survive the entire cut, determine the earliest
      // prefix that guarantees capture rather than charging for unused travel.
      for(let i=0;i<starts.length;i++){
        if(starts[i]===path[0]){values[i]=1;continue;}
        if(values[i]>path.length)continue;
        let m=bits[starts[i]];
        for(let j=0;j<path.length;j++){
          m&=masks[j+1];
          if(!m){values[i]=j+1;break;}
          if(j+1<path.length)m=reach(m,masks[j+1]);
        }
      }
      return values;
    }

    function strategy(b,L,starts,previous=[]){
      let best=Array(starts.length).fill(Infinity),chosen=Array(starts.length).fill(null);
      const plans=makePlans(b,L,starts,previous);
      let planCount=0;
      for(const plan of plans){
        if(planCount&&(planCount&7)===0&&performance.now()>=deadline)break;
        planCount++;
        const values=planValues(plan.p,L,b,starts);
        for(let i=0;i<starts.length;i++){
          // Slight preference for a coherent ongoing route; never override a
          // clearly superior cut or a direct capture.
          const v=values[i]-(plan.kind==='continue'?0.20:0)+0.002*plan.p.length;
          if(v<best[i]) {best[i]=v;chosen[i]=plan;}
        }
      }
      return {best,chosen,planCount};
    }

    function solve(request){
      const start=performance.now();
      deadline=start+(request.budget??60);
      nodes=0;
      if(dp.size>=100000)dp.clear();
      try{return choose(request,start);}
      finally{deadline=Infinity;}
    }
    function choose({role,a,b,destroyed,previousPlan=[],proof=null,complete=0},start){
      let L=ALL&~BigInt(destroyed)&~bits[b];
      // Forget disconnected ice Rockhopper can never return to. At the shared initial
      // tile preserve every component accessible in the first move.
      if(a===b&&role==='runner') {
        let relevant=0n;for(const c of adj[a])if(bits[c]&L)relevant|=component(bits[c],L);
        L=relevant;
      } else if(L&bits[a])L=component(bits[a],L);

      if(role==='runner') {
        const paths=pathsForRunner(a,b,L);
        if(!paths.size)return {path:[],exact:true,depth:0,nodes,detail:'No escape'};
        let safe=[...paths.keys()].filter(p=>!(near[b]&bits[p]));
        if(!safe.length) {
          const p=[...paths.keys()].sort((u,v)=>dist(v,b)-dist(u,b))[0];
          return {path:paths.get(p),exact:true,depth:0,nodes,detail:'Capture unavoidable'};
        }
        const {best,planCount}=strategy(b,L,safe);
        prepare(L);
        const merit=p=>best[safe.indexOf(p)]+0.065*dist(p,b)+0.012*count(reach(bits[p],L))+0.001*(paths.get(p).length);
        let candidates=safe.slice(),depth=1,exact=false;
        // Evaluate every endpoint simultaneously. Only discard an endpoint
        // when a strictly deeper survival horizon has been proved.
        let m=safe.reduce((s,p)=>s|bits[p],0n);
        try {
          for(let j=2;j<=Math.min(250,Math.max(10*n,8));j++){
            if(performance.now()>deadline)break;
            const q=Q(L,b,j,m);
            if(!q){exact=true;break;}
            m=q;depth=j;candidates=candidates.filter(p=>q&bits[p]);
          }
        } catch(e){if(e!==TIMEOUT)throw e;}
        candidates.sort((u,v)=>merit(v)-merit(u)||u-v);
        const p=candidates[0];
        return {path:paths.get(p),exact,depth,nodes,plans:planCount,estimate:best[safe.indexOf(p)],ms:Math.round(performance.now()-start)};
      } else {
        if(adj[b].includes(a))return {path:[a],exact:true,depth:0,nodes,plan:[],detail:'Immediate capture'};
        // From a real game's initial position, the proof policy guarantees
        // the known optimal capture bound even for an adversarial runner.
        // For arbitrary positions not on that policy, use exact search and planning.
        if(typeof proofChaser==='function'){
          const certified=proofChaser(n,a,b,destroyed,proof,complete);
          // A short exact tactical refutation may capture a careless runner
          // before the global certificate deadline. Upon switching, the
          // remaining horizon only decreases, so it stays cheap to re-solve.
          const tactical=proof?.stage==='tactical'&&proof.expected===b;
          const bound=tactical?proof.bound:certified?.bound;
          if(bound!==undefined){
            // The packed search can afford the longer tactical horizon even
            // on a large board once the remaining island fits in 64 bits.
            const limit=Math.min(count(L)<=64?9:5,bound-1-(tactical?0:1));
            // Waiting on the current tile already survives any shorter chase.
            const first=dist(a,b)-1;
            if(certified&&(first>limit||(escape(L,b,limit+1)&bits[a])))return certified;
            prepare(L);
            try{
              for(let j=first;j<=limit;j++){
                for(const c of adj[b]){
                  if(dist(a,c)<=j&&!(W(L&~bits[c],c,j)&bits[a])){
                    return {path:[c],proof:{stage:'tactical',expected:c,bound:j},certified:true,exact:true,kind:'Exact tactical capture',bound:j+1,depth:j-1,nodes,ms:Math.round(performance.now()-start)};
                  }
                }
              }
            }catch(e){if(e!==TIMEOUT)throw e;}
          }
          if(certified)return certified;
        }
        const {best,chosen,planCount}=strategy(b,L,[a],previousPlan);
        prepare(L);
        let plan=chosen[0],moves=adj[b].slice();
        if(plan)moves.sort((u,v)=>Number(v===plan.p[0])-Number(u===plan.p[0]));
        let exact=false,depth=0,winning=null;
        try {
          for(let j=1;j<=Math.min(250,Math.max(10*n,8));j++){
            if(performance.now()>deadline)break;
            let failed=null;
            for(const c of moves){
              if(!(W(L&~bits[c],c,j)&bits[a])){failed=c;break;}
            }
            if(failed!==null){winning=failed;exact=true;break;}
            depth=j;
          }
        } catch(e){if(e!==TIMEOUT)throw e;}
        const p=winning??plan?.p[0]??moves[0];
        const remaining=(plan&&plan.p[0]===p)?plan.p.slice(1):[];
        return {path:[p],plan:remaining,exact,depth,nodes,plans:planCount,estimate:best[0],kind:plan?.kind,ms:Math.round(performance.now()-start)};
      }
    }
    return {solve,W,Q,pathsForRunner,ALL,bits,near,adj,reach,component,list,dist,rect,planValues,makePlans,tail};
  }
  if(typeof module!=='undefined'&&module.exports)module.exports={createEngine,proofChaser:typeof proofChaser==='function'?proofChaser:null};
  if(typeof self!=='undefined'&&typeof self.postMessage==='function'&&typeof document==='undefined'){
    let engine=null,lastN=0;
    self.onmessage=e=>{
      const {id,n,...request}=e.data;
      try{if(n!==lastN){engine=createEngine(n);lastN=n;}
        const result=engine.solve(request);self.postMessage({id,result});
      }catch(err){self.postMessage({id,error:String(err?.stack||err)});}
    };
  }
  if (typeof document !== 'undefined') {
    root.IceTagEngine = {
      createEngine,
      workerSource: () => `(${installIceTagEngine.toString()})(globalThis);`
    };
  }
})(globalThis);
